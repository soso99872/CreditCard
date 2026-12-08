#!/usr/bin/env node
// 資料驗證工具。
// 用法：node scripts/validate.mjs [資料目錄]（預設 data）
// exit 0：資料完整；exit 1：至少一條規則有問題，並印出檔名、卡片 id、規則 id 與原因。

import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { normalize } from "../src/engine/normalize.mjs";
import { REGION_CATEGORY_IDS } from "../src/engine/rules.mjs";
import {
  isValidDateString,
  domainInWhitelist,
  loadJsonIfExists,
  loadBankFiles,
  diffDays,
} from "./lib.mjs";

const VALID_CAP_UNITS = ["TWD", "point"];
const VALID_CAP_PERIODS = [
  "month",
  "quarter",
  "billing-cycle",
  "campaign",
  "year",
  "per-transaction",
];
const VALID_SCOPE_TYPES = ["general", "category", "merchant"];
const VALID_BATCHES = [1, 2, 3];
const VALID_SOURCE_TYPES = ["official", "third-party"];
const VALID_CONDITION_TAGS = ["asset", "autopay", "ebill", "newcard", "plan", "quota", "register", "spend"];
const THIRD_PARTY_MAX_AGE_DAYS = 90;
const ISSUER_ID_RE = /^[a-z0-9-]+$/;

/**
 * 檢查 issuers.json 本身的結構，回傳錯誤訊息陣列。
 * 不論 data/banks/ 是否有資料都會執行（只要 issuers.json 存在）。
 */
function validateIssuers(issuers) {
  const errors = [];

  if (!Array.isArray(issuers)) {
    errors.push(`[data/issuers.json] 內容必須是陣列`);
    return errors;
  }

  const seenIds = new Set();

  for (const [idx, issuer] of issuers.entries()) {
    const label = `[data/issuers.json] issuers[${idx}]（${issuer?.id ?? issuer?.name ?? "未知"}）`;

    if (!issuer || typeof issuer.id !== "string" || issuer.id === "") {
      errors.push(`${label}：缺少 id`);
    } else if (!ISSUER_ID_RE.test(issuer.id)) {
      errors.push(`${label}：id 格式錯誤，只能是小寫英數與連字號`);
    } else if (seenIds.has(issuer.id)) {
      errors.push(`${label}：id 重複`);
    } else {
      seenIds.add(issuer.id);
    }

    if (!issuer?.name || typeof issuer.name !== "string") {
      errors.push(`${label}：缺少 name`);
    }

    const domains = issuer?.officialDomains;
    let domainsValid = false;
    if (!Array.isArray(domains) || domains.length === 0) {
      errors.push(`${label}：officialDomains 必須是非空字串陣列`);
    } else {
      domainsValid = true;
      for (const domain of domains) {
        const isBadDomain =
          typeof domain !== "string" ||
          domain === "" ||
          /https?:\/\//i.test(domain) ||
          domain.includes("/") ||
          /\s/.test(domain);
        if (isBadDomain) {
          errors.push(`${label}：officialDomains 內的網域「${domain}」格式錯誤（不可包含 http(s):// 或路徑）`);
          domainsValid = false;
        }
      }
    }

    if (typeof issuer?.cardListUrl !== "string" || issuer.cardListUrl === "") {
      errors.push(`${label}：缺少 cardListUrl`);
    } else {
      let url = null;
      try {
        url = new URL(issuer.cardListUrl);
      } catch {
        errors.push(`${label}：cardListUrl 不是合法 URL`);
      }
      if (url && url.protocol !== "https:") {
        errors.push(`${label}：cardListUrl 必須是 https`);
      }
      if (url && domainsValid && !domainInWhitelist(issuer.cardListUrl, domains)) {
        errors.push(`${label}：cardListUrl 網域不在自己的 officialDomains 內`);
      }
    }

    if (!VALID_BATCHES.includes(issuer?.batch)) {
      errors.push(`${label}：batch 必須是 ${VALID_BATCHES.join("、")} 之一`);
    }
  }
  return errors;
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * 檢查第三方來源規則（v2.4）的來源欄位，回傳錯誤訊息陣列。
 * 文章日期必須不晚於 checkedAt，且距 checkedAt 不超過 90 天。
 */
function validateThirdPartySource(rule, ruleLoc) {
  const errors = [];
  const checkedOk = isValidDateString(rule.checkedAt);

  const checkArticleDate = (field, value) => {
    if (!isValidDateString(value)) {
      errors.push(`${ruleLoc}：第三方來源缺少或格式錯誤的 ${field}（文章發布或更新日，YYYY-MM-DD）`);
      return;
    }
    if (!checkedOk) return;
    const age = diffDays(value, rule.checkedAt);
    if (age < 0) {
      errors.push(`${ruleLoc}：${field}（${value}）晚於 checkedAt（${rule.checkedAt}）`);
    } else if (age > THIRD_PARTY_MAX_AGE_DAYS) {
      errors.push(`${ruleLoc}：${field}（${value}）距 checkedAt（${rule.checkedAt}）超過 ${THIRD_PARTY_MAX_AGE_DAYS} 天`);
    }
  };

  const checkHttps = (field, value) => {
    if (hostnameOf(value) === null) {
      errors.push(`${ruleLoc}：${field}（${value}）不是合法 URL`);
    } else if (new URL(value).protocol !== "https:") {
      errors.push(`${ruleLoc}：${field}（${value}）必須是 https`);
    }
  };

  if (!rule.sourceUrl) {
    errors.push(`${ruleLoc}：缺少 sourceUrl`);
  } else {
    checkHttps("sourceUrl", rule.sourceUrl);
  }
  checkArticleDate("sourcePublishedAt", rule.sourcePublishedAt);

  const hasSecondUrl = rule.secondSourceUrl !== undefined && rule.secondSourceUrl !== null;
  const hasSecondDate = rule.secondSourcePublishedAt !== undefined && rule.secondSourcePublishedAt !== null;
  if (hasSecondUrl !== hasSecondDate) {
    errors.push(`${ruleLoc}：secondSourceUrl 與 secondSourcePublishedAt 必須一起填或一起不填`);
  } else if (hasSecondUrl) {
    checkHttps("secondSourceUrl", rule.secondSourceUrl);
    const h1 = hostnameOf(rule.sourceUrl);
    const h2 = hostnameOf(rule.secondSourceUrl);
    if (h1 && h2 && h1 === h2) {
      errors.push(`${ruleLoc}：secondSourceUrl 與 sourceUrl 網域相同（${h1}），第二來源必須是不同網域`);
    }
    checkArticleDate("secondSourcePublishedAt", rule.secondSourcePublishedAt);
  }

  // 權益期間要涵蓋整理日
  if (checkedOk) {
    // announcedAhead：官方已公告、起日在整理日之後的規則（例：2027-01-01 起），只能搭配官方來源
    const ahead = rule.announcedAhead === true && (rule.sourceType ?? "official") === "official";
    if (isValidDateString(rule.validFrom) && rule.validFrom > rule.checkedAt && !ahead) {
      errors.push(`${ruleLoc}：validFrom（${rule.validFrom}）晚於 checkedAt（${rule.checkedAt}），期間未涵蓋整理日`);
    }
    if (isValidDateString(rule.validTo) && rule.validTo < rule.checkedAt) {
      errors.push(`${ruleLoc}：validTo（${rule.validTo}）早於 checkedAt（${rule.checkedAt}），期間未涵蓋整理日`);
    }
  }
  return errors;
}

// 省錢日檢查（sprint 014 T04）：data/savings-days.json 每筆名稱、起訖日、查詢日、https 來源。
export function validateSavingsDays(days) {
  if (!Array.isArray(days)) return ["[savings-days.json] 必須是陣列"];
  const errors = [];
  days.forEach((d, i) => {
    const loc = "[savings-days.json] #" + (i + 1) + (d?.name ? " " + d.name : "");
    if (!d?.name) errors.push(loc + "：缺少 name");
    for (const k of ["start", "end", "dataDate"]) if (!isValidDateString(d?.[k])) errors.push(loc + "：" + k + " 缺少或格式錯誤（YYYY-MM-DD）");
    if (isValidDateString(d?.start) && isValidDateString(d?.end) && d.start > d.end) errors.push(loc + "：start 不能晚於 end");
    if (!(d?.sourceUrl || "").startsWith("https://")) errors.push(loc + "：sourceUrl 必須是 https 網址");
    if (d?.note !== undefined && typeof d.note !== "string") errors.push(loc + "：note 必須是字串");
  });
  return errors;
}

// 點數規則檢查（sprint 014 T02）：data/point-rules.json 結構、證據標記、單位要對得上卡片資料的 rewardUnit。
const EVIDENCE = ["official", "inferred"];
const EXPIRY_KINDS = ["per-batch", "all-at-once", "none"];
export function validatePointRules(pointRules, bankFiles) {
  const errors = [];
  if (!isValidDateString(pointRules?.checkedAt)) errors.push("[point-rules.json] 缺少或格式錯誤的 checkedAt");
  if (!Array.isArray(pointRules?.rules)) return [...errors, "[point-rules.json] rules 必須是陣列"];
  const cardUnits = new Set();
  for (const { data } of bankFiles) for (const c of data?.cards || []) for (const u of [c.rewardUnit, ...(c.rules || []).map((r) => r.rewardUnit)]) if (u) cardUnits.add(u);
  const ids = new Set();
  const units = new Set();
  for (const r of pointRules.rules) {
    const loc = "[point-rules.json] " + (r?.id ?? "(無 id)");
    if (!r?.id || ids.has(r.id)) errors.push(loc + "：id 缺少或重複");
    ids.add(r?.id);
    if (!r?.unit || units.has(r.unit)) errors.push(loc + "：unit 缺少或重複");
    units.add(r?.unit);
    if (r?.unit && !cardUnits.has(r.unit)) errors.push(loc + "：unit「" + r.unit + "」沒有任何卡片的 rewardUnit 對得上");
    if (!isValidDateString(r?.checkedAt)) errors.push(loc + "：缺少或格式錯誤的 checkedAt");
    if (r?.sourceUrl !== null && !(r?.sourceUrl || "").startsWith("https://")) errors.push(loc + "：sourceUrl 必須是 https 網址或 null");
    if (r?.sourceLabel !== undefined && !(typeof r.sourceLabel === "string" && r.sourceLabel.trim())) errors.push(loc + "：sourceLabel 要是非空字串");
    const pv = r?.pointValue;
    if (!(pv?.twd > 0) || !EVIDENCE.includes(pv?.evidence)) errors.push(loc + "：pointValue 要有 twd（正數）與 evidence");
    const items = [...(r?.uses || []), ...(r?.miles?.items || []), ...(r?.expiry?.items || []), ...(r?.miles?.programs || [])];
    if (!r?.uses?.length || !r?.miles || !r?.expiry?.rule || !r?.expiry?.items?.length) errors.push(loc + "：缺 uses、miles 或 expiry");
    for (const it of items) if (!EVIDENCE.includes(it.evidence)) errors.push(loc + "：項目缺 evidence（official／inferred）");
    if (!EXPIRY_KINDS.includes(r?.expiry?.rule?.kind)) errors.push(loc + "：expiry.rule.kind 不合法");
    if (r?.sourceUrl === null && items.concat(pv || []).some((it) => it.evidence === "official" && !it.sourceUrl)) errors.push(loc + "：沒有來源網址的規則不能標 official");
    for (const p of r?.miles?.programs || []) {
      if (!(p.points > 0 && p.miles > 0)) errors.push(loc + "：哩程方案 points／miles 必須是正數");
      else if (p.costPerMile != null && Math.abs(p.costPerMile - (pv?.twd * p.points) / p.miles) > 0.005) errors.push(loc + "：" + p.airline + " 每哩成本與 1 點值×點數÷哩數對不上");
      if (!isValidDateString(p.from) || !isValidDateString(p.to)) errors.push(loc + "：" + p.airline + " 缺 from／to");
    }
  }
  return errors;
}

// 商家庫檢查：merchants.json 本身（id 不重複、類別有效、正規化名稱不重複），
// 以及 verified 卡的 merchant 規則商家名稱都要對得上商家庫。草稿卡不檢查。
function validateMerchants(merchants, categoryIds, bankFiles) {
  const errors = [];
  const keyOwner = new Map(); // 正規化名稱 -> 商家 id
  const seenIds = new Set();
  for (const m of merchants || []) {
    const loc = `[merchants.json] 商家 ${m?.id ?? "(無 id)"}`;
    if (!m?.id || typeof m.id !== "string") errors.push(`${loc}：缺少 id`);
    else if (seenIds.has(m.id)) errors.push(`${loc}：id 重複`);
    else seenIds.add(m.id);
    if (!m?.name) errors.push(`${loc}：缺少 name`);
    if (m?.overseas !== undefined && typeof m.overseas !== "boolean") errors.push(`${loc}：overseas 必須是布林值（未標＝境內）`);
    if (m?.category === "general" || !categoryIds.has(m?.category)) {
      errors.push(`${loc}：category「${m?.category}」不是有效類別（general 不可用）`);
    }
    for (const n of [m?.name, ...(m?.aliases || [])]) {
      const key = normalize(n);
      if (!key) continue;
      const owner = keyOwner.get(key);
      if (owner && owner !== m.id) errors.push(`${loc}：名稱「${n}」與商家 ${owner} 的名稱／別名相同（正規化後）`);
      else keyOwner.set(key, m.id);
    }
  }
  for (const { file, data } of bankFiles) {
    for (const card of data?.cards || []) {
      if (card.verified !== true) continue;
      for (const rule of card.rules || []) {
        const ex = rule?.scope?.excludeMerchants;
        if (ex !== undefined) {
          if (!Array.isArray(ex) || ex.length === 0) {
            errors.push(`[banks/${file}] 卡片 ${card.id} 規則 ${rule.id}：scope.excludeMerchants 必須是非空陣列`);
          } else {
            for (const name of ex) {
              if (typeof name !== "string" || !name.trim()) {
                errors.push(`[banks/${file}] 卡片 ${card.id} 規則 ${rule.id}：scope.excludeMerchants 含空字串或非字串`);
              } else if (!keyOwner.has(normalize(name))) {
                errors.push(`[banks/${file}] 卡片 ${card.id} 規則 ${rule.id}：excludeMerchants 商家「${name}」對不上 merchants.json`);
              }
            }
          }
        }
        for (const key of ["excludeRegions", "onlyRegions"]) {
          const regions = rule?.scope?.[key];
          if (regions === undefined) continue;
          if (!Array.isArray(regions) || regions.length === 0 || regions.some((r) => !REGION_CATEGORY_IDS.has(r))) {
            errors.push(`[banks/${file}] 卡片 ${card.id} 規則 ${rule.id}：scope.${key} 必須是非空陣列，且只能是地區分類 id`);
          }
        }
        if (rule?.scope?.type !== "merchant") continue;
        for (const name of rule.scope.merchants || []) {
          if (!keyOwner.has(normalize(name))) {
            errors.push(`[banks/${file}] 卡片 ${card.id} 規則 ${rule.id}：商家「${name}」對不上 merchants.json`);
          }
        }
      }
    }
  }
  return errors;
}

/**
 * 執行驗證，回傳錯誤訊息陣列（空陣列代表通過）。
 * 拆成獨立函式方便測試直接呼叫，不必透過 process.exit。
 */
export async function validate(dataDir) {
  const errors = [];

  const categories = await loadJsonIfExists(path.join(dataDir, "categories.json"));
  if (!categories) {
    errors.push(`[data/categories.json] 找不到檔案，無法驗證類別 id`);
  }
  const categoryIds = new Set((categories || []).map((c) => c.id));
  for (const c of categories || []) {
    if (c.parent === undefined) continue;
    const loc = `[categories.json] 類別 ${c.id}`;
    if (!categoryIds.has(c.parent)) errors.push(`${loc}：parent「${c.parent}」不是有效類別 id`);
    else {
      const seen = new Set([c.id]); // 沿 parent 往上走，遇到走過的 id 就是成環
      for (let p = c.parent; p; p = categories.find((x) => x.id === p)?.parent) {
        if (seen.has(p)) { errors.push(`${loc}：parent 成環（${p}）`); break; }
        seen.add(p);
      }
    }
  }

  const issuers = await loadJsonIfExists(path.join(dataDir, "issuers.json"));
  const bankFiles = await loadBankFiles(path.join(dataDir, "banks"));

  if (issuers === null) {
    if (bankFiles.length > 0) {
      errors.push(`[data/issuers.json] 找不到檔案，但 data/banks/ 已有資料，無法檢查官方網域白名單`);
    }
  } else {
    errors.push(...validateIssuers(issuers));
  }

  const issuerById = new Map(
    Array.isArray(issuers) ? issuers.map((i) => [i.id, i]) : []
  );

  const seenCardIds = new Map(); // cardId -> file
  const seenRuleIds = new Map(); // ruleId -> file

  for (const { file, bankId, data } of bankFiles) {
    const loc = `[banks/${file}]`;

    if (!data || typeof data !== "object") {
      errors.push(`${loc} 內容不是物件`);
      continue;
    }

    if (data.bankId !== bankId) {
      errors.push(`${loc} bankId（"${data.bankId}"）與檔名（"${bankId}"）不一致`);
    }

    if (!isValidDateString(data.checkedAt)) {
      errors.push(`${loc} 缺少或格式錯誤的 checkedAt（涵蓋清單查閱日期）`);
    }

    const issuer = issuerById.get(bankId);
    if (issuers && !issuer) {
      errors.push(`${loc} 在 issuers.json 中找不到對應的銀行設定（id: ${bankId}）`);
    }

    if (!Array.isArray(data.coverage) || data.coverage.length === 0) {
      errors.push(`${loc} coverage 必須是至少一筆的陣列`);
    } else {
      for (const [idx, item] of data.coverage.entries()) {
        const covLoc = `${loc} coverage[${idx}]（${item?.cardName ?? "未命名"}）`;
        if (!item || typeof item.cardName !== "string" || item.cardName === "") {
          errors.push(`${covLoc}：缺少 cardName`);
        }
        if (item?.status !== "included" && item?.status !== "excluded") {
          errors.push(`${covLoc}：status 必須是 included 或 excluded`);
        } else if (item.status === "included" && !item.cardId) {
          errors.push(`${covLoc}：included 時必須有 cardId`);
        } else if (item.status === "excluded" && !String(item.reason ?? "").trim()) {
          errors.push(`${covLoc}：excluded 時必須有 reason`);
        }
      }
    }

    if (!Array.isArray(data.cards)) {
      errors.push(`${loc} cards 必須是至少一筆的陣列`);
      continue;
    }

    if (data.cards.length === 0) {
      // 例外：整家銀行官方網站打不開，coverage 已列出至少一筆、且全部是 excluded
      // 並附上原因時，允許 cards 為空陣列（代表完全無法查證任何卡片）。
      // 注意：這個例外只接受 cards 本身就是空陣列（Array.isArray(cards) && cards.length === 0），
      // 若 cards 根本不是陣列（例如欄位缺漏、型別錯誤），一律視為錯誤，不適用此例外。
      const allExcludedWithReason =
        Array.isArray(data.coverage) &&
        data.coverage.length > 0 &&
        data.coverage.every(
          (item) => item && item.status === "excluded" && String(item.reason ?? "").trim()
        );
      if (!allExcludedWithReason) {
        errors.push(`${loc} cards 必須是至少一筆的陣列`);
      }
      continue;
    }

    for (const card of data.cards) {
      const cardLabel = card?.id ?? card?.name ?? "(未知卡片)";
      const cardLoc = `${loc} 卡片 ${cardLabel}`;

      if (!card.id) {
        errors.push(`${cardLoc}：缺少 id`);
      } else if (seenCardIds.has(card.id)) {
        errors.push(`${cardLoc}：id 重複（已出現在 ${seenCardIds.get(card.id)}）`);
      } else {
        seenCardIds.set(card.id, file);
      }

      if (!card.name) {
        errors.push(`${cardLoc}：缺少 name`);
      }

      if (card.verified !== undefined && typeof card.verified !== "boolean") {
        errors.push(`${cardLoc}：verified 必須是布林值（沒有這個欄位則視為 false，草稿卡）`);
      }

      if (!card.sourceUrl) {
        errors.push(`${cardLoc}：缺少 sourceUrl`);
      } else if (issuer && !domainInWhitelist(card.sourceUrl, issuer.officialDomains)) {
        errors.push(`${cardLoc}：sourceUrl（${card.sourceUrl}）網域不在 ${bankId} 的官方網域白名單內`);
      }

      if (card.rewardUnit !== undefined && (typeof card.rewardUnit !== "string" || !card.rewardUnit.trim())) {
        errors.push(`${cardLoc}：rewardUnit 必須是非空字串（現金回饋、刷卡金或點數名稱）`);
      }
      if (card.rewardUnit && card.pointValue?.unit && card.rewardUnit !== card.pointValue.unit) {
        errors.push(`${cardLoc}：rewardUnit（${card.rewardUnit}）與 pointValue.unit（${card.pointValue.unit}）不一致`);
      }
      const NETWORKS = ["visa", "mastercard", "jcb", "amex", "unionpay"];
      if (card.networks !== undefined && (!Array.isArray(card.networks) || !card.networks.length || card.networks.some((n) => !NETWORKS.includes(n)))) {
        errors.push(`${cardLoc}：networks 必須是非空陣列，值只能是 ${NETWORKS.join("／")}`);
      }
      for (const rule of card.rules || []) {
        const rn = rule.network === undefined ? [] : [].concat(rule.network);
        if (rule.network !== undefined && (!rn.length || rn.some((n) => !NETWORKS.includes(n)))) {
          errors.push(`${cardLoc}：規則 ${rule.id} 的 network 只能是 ${NETWORKS.join("／")}（或它們的陣列）`);
        }
        if (rule.rewardUnit !== undefined && (typeof rule.rewardUnit !== "string" || !rule.rewardUnit.trim())) {
          errors.push(`${cardLoc}：規則 ${rule.id} 的 rewardUnit 必須是非空字串`);
        }
      }

      if (card.pointValue) {
        const pv = card.pointValue;
        if (typeof pv.twdPerPoint !== "number" || !Number.isFinite(pv.twdPerPoint)) {
          errors.push(`${cardLoc}：pointValue.twdPerPoint 必須是數字`);
        }
        if (!pv.sourceUrl) {
          errors.push(`${cardLoc}：pointValue 缺少 sourceUrl`);
        } else if (issuer && !domainInWhitelist(pv.sourceUrl, issuer.officialDomains)) {
          errors.push(`${cardLoc}：pointValue.sourceUrl（${pv.sourceUrl}）網域不在白名單內`);
        }
        if (!isValidDateString(pv.checkedAt)) {
          errors.push(`${cardLoc}：pointValue 缺少或格式錯誤的 checkedAt`);
        }
      }

      if (!Array.isArray(card.rules) || card.rules.length === 0) {
        errors.push(`${cardLoc}：rules 必須是至少一筆的陣列`);
        continue;
      }

      let hasGeneralRule = false;

      for (const rule of card.rules) {
        const ruleLabel = rule?.id ?? "(未知規則)";
        const ruleLoc = `${cardLoc} 規則 ${ruleLabel}`;

        if (!rule.id) {
          errors.push(`${ruleLoc}：缺少 id`);
        } else if (seenRuleIds.has(rule.id)) {
          errors.push(`${ruleLoc}：id 重複（已出現在 ${seenRuleIds.get(rule.id)}）`);
        } else {
          seenRuleIds.set(rule.id, file);
        }

        if (typeof rule.rate !== "number" || !Number.isFinite(rule.rate) || rule.rate < 0) {
          errors.push(`${ruleLoc}：缺少或格式錯誤的 rate（必須是非負數字）`);
        }

        const scope = rule.scope;
        if (!scope || !VALID_SCOPE_TYPES.includes(scope.type)) {
          errors.push(`${ruleLoc}：scope.type 必須是 ${VALID_SCOPE_TYPES.join("/")} 之一`);
        } else {
          if (scope.type === "general") {
            hasGeneralRule = true;
          } else if (scope.type === "category") {
            if (!Array.isArray(scope.categories) || scope.categories.length === 0) {
              errors.push(`${ruleLoc}：scope.type 為 category 時必須有 categories 陣列`);
            } else if (categories) {
              for (const catId of scope.categories) {
                if (!categoryIds.has(catId)) {
                  errors.push(`${ruleLoc}：scope.categories 含未知類別 id「${catId}」`);
                }
              }
            }
          } else if (scope.type === "merchant") {
            if (!Array.isArray(scope.merchants) || scope.merchants.length === 0) {
              errors.push(`${ruleLoc}：scope.type 為 merchant 時必須有 merchants 陣列`);
            }
            if (scope.basis && scope.basis !== "mcc" && scope.basis !== "merchant-list") {
              errors.push(`${ruleLoc}：scope.basis 必須是 mcc 或 merchant-list`);
            }
          }
        }

        if (rule.cap !== null && rule.cap !== undefined) {
          const cap = rule.cap;
          if (typeof cap.amount !== "number" || !Number.isFinite(cap.amount) || cap.amount < 0) {
            errors.push(`${ruleLoc}：cap.amount 必須是非負數字`);
          }
          if (!VALID_CAP_UNITS.includes(cap.unit)) {
            errors.push(`${ruleLoc}：cap.unit 必須是 ${VALID_CAP_UNITS.join("/")} 之一`);
          }
          if (!VALID_CAP_PERIODS.includes(cap.period)) {
            errors.push(`${ruleLoc}：cap.period 必須是 ${VALID_CAP_PERIODS.join("/")} 之一`);
          }
        }

        // baseRate／subCaps（sprint 012）：基本回饋 % 與加碼裡另有上限的部分
        if (rule.baseRate !== undefined) {
          if (typeof rule.baseRate !== "number" || !(rule.baseRate >= 0 && rule.baseRate <= rule.rate)) {
            errors.push(`${ruleLoc}：baseRate 必須是介於 0 和 rate 之間的數字`);
          }
        }
        if (rule.subCaps !== undefined) {
          const subs = rule.subCaps;
          if (!Array.isArray(subs) || subs.some((s) => typeof s?.rate !== "number" || !(s.rate > 0) || !s.cap || typeof s.cap.amount !== "number" || !VALID_CAP_UNITS.includes(s.cap.unit) || !VALID_CAP_PERIODS.includes(s.cap.period))) {
            errors.push(`${ruleLoc}：subCaps 必須是 [{ rate, cap: { amount, unit, period } }]`);
          } else {
            if (!rule.cap) errors.push(`${ruleLoc}：subCaps 只能出現在有 cap 的規則`);
            if (typeof rule.baseRate !== "number") errors.push(`${ruleLoc}：有 subCaps 就必須填 baseRate`);
            else if (rule.baseRate + subs.reduce((s, x) => s + x.rate, 0) > rule.rate + 1e-9) {
              errors.push(`${ruleLoc}：baseRate＋subCaps 的 rate 合計不得超過 rate`);
            }
          }
        }

        if (rule.conditions !== undefined && !Array.isArray(rule.conditions)) {
          errors.push(`${ruleLoc}：conditions 必須是陣列`);
        }

        // conditionTags：verified 卡每條規則必填；值在列舉內、依字母排序、不重複
        const tags = rule.conditionTags;
        if (tags === undefined) {
          if (card.verified === true) errors.push(`${ruleLoc}：verified 卡的規則缺少 conditionTags（沒有條件請填 []）`);
        } else if (!Array.isArray(tags) || tags.some((x) => !VALID_CONDITION_TAGS.includes(x))) {
          errors.push(`${ruleLoc}：conditionTags 必須是陣列，值只能是 ${VALID_CONDITION_TAGS.join("/")}`);
        } else if (tags.some((x, i) => i > 0 && x <= tags[i - 1])) {
          errors.push(`${ruleLoc}：conditionTags 必須依字母排序且不重複`);
        }
        if (rule.capGroup !== undefined && typeof rule.capGroup !== "string") {
          errors.push(`${ruleLoc}：capGroup 必須是字串`);
        }

        if (rule.validFrom !== null && !isValidDateString(rule.validFrom)) {
          errors.push(`${ruleLoc}：缺少或格式錯誤的 validFrom（可填 null 代表官方未寫起日，不得是其他格式錯誤）`);
        }

        if (rule.validTo !== null && rule.validTo !== undefined) {
          if (!isValidDateString(rule.validTo)) {
            errors.push(`${ruleLoc}：validTo 格式錯誤（應為 YYYY-MM-DD 或 null）`);
          } else if (isValidDateString(rule.validFrom) && rule.validTo < rule.validFrom) {
            errors.push(`${ruleLoc}：validTo 早於 validFrom`);
          }
        }

        const sourceType = rule.sourceType ?? "official";
        if (!VALID_SOURCE_TYPES.includes(sourceType)) {
          errors.push(`${ruleLoc}：sourceType 必須是 ${VALID_SOURCE_TYPES.join("/")} 之一（沒寫視為 official）`);
        } else if (sourceType === "third-party") {
          errors.push(...validateThirdPartySource(rule, ruleLoc));
        } else if (!rule.sourceUrl) {
          errors.push(`${ruleLoc}：缺少 sourceUrl`);
        } else if (issuer && !domainInWhitelist(rule.sourceUrl, issuer.officialDomains)) {
          errors.push(`${ruleLoc}：sourceUrl（${rule.sourceUrl}）網域不在 ${bankId} 的官方網域白名單內`);
        }

        if (!isValidDateString(rule.checkedAt)) {
          errors.push(`${ruleLoc}：缺少或格式錯誤的 checkedAt`);
        }
      }

      if (!hasGeneralRule) {
        errors.push(`${cardLoc}：沒有 scope.type 為 general 的一般消費規則`);
      }
    }
  }

  const merchants = await loadJsonIfExists(path.join(dataDir, "merchants.json"));
  const usesMerchants = bankFiles.some(({ data }) =>
    (data?.cards || []).some((c) => c.verified === true && (c.rules || []).some((r) => r?.scope?.type === "merchant"))
  );
  if (merchants === null) {
    if (usesMerchants) errors.push(`[data/merchants.json] 找不到檔案，但 verified 卡有 merchant 規則`);
  } else {
    errors.push(...validateMerchants(merchants, categoryIds, bankFiles));
  }

  const pointRules = await loadJsonIfExists(path.join(dataDir, "point-rules.json"));
  if (pointRules !== null) errors.push(...validatePointRules(pointRules, bankFiles));

  const savingsDays = await loadJsonIfExists(path.join(dataDir, "savings-days.json"));
  if (savingsDays !== null) errors.push(...validateSavingsDays(savingsDays));

  const cardIds = new Set(bankFiles.flatMap(({ data }) => (data?.cards || []).map((c) => c.id)));
  const merchantIds = new Set((merchants || []).map((m) => m.id));
  const guides = await loadJsonIfExists(path.join(dataDir, "guides.json"));
  if (guides !== null) errors.push(...validateGuides(guides, cardIds, merchantIds));
  const offers = await loadJsonIfExists(path.join(dataDir, "offers.json"));
  if (offers !== null) errors.push(...validateOffers(offers, cardIds, merchantIds));
  const cardImages = await loadJsonIfExists(path.join(dataDir, "card-images.json"));
  if (cardImages !== null) errors.push(...validateCardImages(cardImages, cardIds, (f) => existsSync(path.join(dataDir, "card-images", f))));
  const cardBasics = await loadJsonIfExists(path.join(dataDir, "card-basics.json"));
  if (cardBasics !== null) {
    const cardDomains = new Map(bankFiles.flatMap(({ bankId, data }) => (data?.cards || []).map((c) => [c.id, issuerById.get(bankId)?.officialDomains || []])));
    errors.push(...validateCardBasics(cardBasics, cardDomains));
  }

  return errors;
}

const GUIDE_TYPES = ["points", "channel", "card-change", "news"];
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isHttps = (u) => typeof u === "string" && hostnameOf(u) !== null && u.startsWith("https://");

/** 檢查 guides.json（文章清單）與 offers.json，回傳錯誤訊息陣列；錯誤訊息帶出是哪一筆。 */
export function validateGuides(guides, cardIds, merchantIds) {
  const errors = [];
  if (!Array.isArray(guides)) return ["[data/guides.json] 內容必須是陣列"];
  const slugs = new Set();
  for (const [i, g] of guides.entries()) {
    const loc = `[data/guides.json] 第 ${i + 1} 筆（${g?.slug ?? "沒有 slug"}）`;
    if (typeof g?.slug !== "string" || !SLUG_RE.test(g.slug)) errors.push(`${loc}：slug 要是小寫英數與連字號`);
    else if (slugs.has(g.slug)) errors.push(`${loc}：slug 重複`);
    else slugs.add(g.slug);
    if (!GUIDE_TYPES.includes(g?.type)) errors.push(`${loc}：type 要是 ${GUIDE_TYPES.join("、")} 其中之一`);
    for (const k of ["title", "summary"]) if (typeof g?.[k] !== "string" || g[k] === "") errors.push(`${loc}：缺少 ${k}`);
    for (const k of ["tags", "keywords"]) if (!Array.isArray(g?.[k]) || g[k].some((x) => typeof x !== "string" || x === "")) errors.push(`${loc}：${k} 要是字串陣列`);
    if (!isValidDateString(g?.checkedAt)) errors.push(`${loc}：checkedAt 要是有效的 YYYY-MM-DD`);
    if (!Array.isArray(g?.relatedCards)) errors.push(`${loc}：relatedCards 要是陣列`);
    else for (const c of g.relatedCards) if (!cardIds.has(c)) errors.push(`${loc}：relatedCards 的卡 id「${c}」不存在`);
    if (!Array.isArray(g?.sources) || g.sources.length === 0) errors.push(`${loc}：sources 至少要有 1 個官方來源網址`);
    else for (const u of g.sources) if (!isHttps(u)) errors.push(`${loc}：sources「${u}」不是 https 網址`);
    if (g?.merchantId !== undefined && merchantIds && !merchantIds.has(g.merchantId)) errors.push(`${loc}：merchantId「${g.merchantId}」不存在`);
  }
  return errors;
}

export function validateOffers(offers, cardIds, merchantIds) {
  const errors = [];
  if (offers?.schemaVersion !== 1) errors.push("[data/offers.json] schemaVersion 要是 1");
  if (!Array.isArray(offers?.items)) return [...errors, "[data/offers.json] items 要是陣列"];
  const ids = new Set();
  for (const [i, o] of offers.items.entries()) {
    const loc = `[data/offers.json] 第 ${i + 1} 筆（${o?.id ?? "沒有 id"}）`;
    if (typeof o?.id !== "string" || !SLUG_RE.test(o.id)) errors.push(`${loc}：id 要是小寫英數與連字號`);
    else if (ids.has(o.id)) errors.push(`${loc}：id 重複`);
    else ids.add(o.id);
    if (typeof o?.title !== "string" || o.title === "") errors.push(`${loc}：缺少 title`);
    if (o?.type !== "news") errors.push(`${loc}：type 目前只能是 news（活動快訊）`);
    if (!Array.isArray(o?.keywords) || o.keywords.some((x) => typeof x !== "string" || x === "")) errors.push(`${loc}：keywords 要是字串陣列`);
    const startOk = isValidDateString(o?.startDate), endOk = isValidDateString(o?.endDate);
    if (!startOk) errors.push(`${loc}：startDate 要是有效的 YYYY-MM-DD`);
    if (!endOk) errors.push(`${loc}：endDate 要是有效的 YYYY-MM-DD`);
    if (startOk && endOk && o.endDate < o.startDate) errors.push(`${loc}：endDate（${o.endDate}）早於 startDate（${o.startDate}）`);
    if (!isValidDateString(o?.checkedAt)) errors.push(`${loc}：checkedAt 要是有效的 YYYY-MM-DD`);
    if (!isHttps(o?.sourceUrl)) errors.push(`${loc}：sourceUrl 要是 https 官方網址`);
    for (const [k, set] of [["cards", cardIds], ["merchants", merchantIds]]) {
      if (!Array.isArray(o?.[k])) errors.push(`${loc}：${k} 要是陣列`);
      else if (set) for (const x of o[k]) if (!set.has(x)) errors.push(`${loc}：${k} 的 id「${x}」不存在`);
    }
  }
  return errors;
}

/** 檢查 card-images.json（卡面圖清單，sprint 015 T15）；fileExists(檔名) 回傳 data/card-images/ 裡有沒有該檔。 */
export function validateCardImages(doc, cardIds, fileExists) {
  const errors = [];
  if (doc?.schemaVersion !== 1) errors.push("[data/card-images.json] schemaVersion 要是 1");
  if (!Array.isArray(doc?.items)) return [...errors, "[data/card-images.json] items 要是陣列"];
  const seen = new Set();
  for (const [i, it] of doc.items.entries()) {
    const loc = `[data/card-images.json] 第 ${i + 1} 筆（${it?.cardId ?? "沒有 cardId"}）`;
    if (!cardIds.has(it?.cardId)) errors.push(`${loc} cardId 在 data/banks/ 找不到`);
    if (seen.has(it?.cardId)) errors.push(`${loc} cardId 重複`);
    seen.add(it?.cardId);
    if (typeof it?.file !== "string" || !/^[a-z0-9-]+.webp$/.test(it.file)) errors.push(`${loc} file 要是 <cardId>.webp 的檔名`);
    else if (!fileExists(it.file)) errors.push(`${loc} 檔案不存在：data/card-images/${it.file}`);
    if (!isHttps(it?.sourceUrl)) errors.push(`${loc} sourceUrl 要是 https 網址`);
    if (!["bank", "competitor"].includes(it?.sourceType)) errors.push(`${loc} sourceType 要是 bank 或 competitor`);
    if (!isValidDateString(it?.fetchedAt)) errors.push(`${loc} fetchedAt 要是 YYYY-MM-DD`);
    // 多款卡面（sprint 018）：faces 第一款就是 file（預設卡面），每款 id 不重複、有名稱與官網來源
    if (it?.faces !== undefined) {
      if (!Array.isArray(it.faces) || it.faces.length < 2) errors.push(`${loc} faces 要是至少 2 款的陣列（只有一款就不要寫）`);
      else {
        if (it.faces[0]?.file !== it.file) errors.push(`${loc} faces 第一款的 file 要跟 file 一樣（預設卡面）`);
        const ids = new Set();
        for (const fc of it.faces) {
          const fl = `${loc} 卡面 ${fc?.id ?? "沒有 id"}`;
          if (typeof fc?.id !== "string" || !/^[a-z0-9-]+$/.test(fc.id) || ids.has(fc.id)) errors.push(`${fl} id 要是不重複的英數字`);
          ids.add(fc?.id);
          if (typeof fc?.name !== "string" || !fc.name.trim()) errors.push(`${fl} 要有 name`);
          if (typeof fc?.file !== "string" || !/^[a-z0-9-]+.webp$/.test(fc.file)) errors.push(`${fl} file 格式不對`);
          else if (!fileExists(fc.file)) errors.push(`${fl} 檔案不存在：data/card-images/${fc.file}`);
          if (!isHttps(fc?.sourceUrl ?? it.sourceUrl)) errors.push(`${fl} sourceUrl 要是 https 網址`);
          if (fc?.network !== undefined && !["visa", "mastercard", "jcb", "amex", "unionpay"].includes(fc.network)) errors.push(`${fl} network 不對`);
        }
      }
    }
  }
  return errors;
}

const BASICS_TEXT_FIELDS = ["annualFee", "feeWaiver", "highlights", "plans", "perks", "eligibility"];

/**
 * 檢查 card-basics.json（熱門卡基本資料，sprint 018 第 19 段）：每句都是官網原文，欄位是字串陣列；
 * 來源與辦卡網址都要是 https 且在該卡銀行的 officialDomains 內。
 * @param {object} doc
 * @param {Map<string, string[]>} cardDomains cardId -> 該卡銀行的官方網域
 */
export function validateCardBasics(doc, cardDomains) {
  const errors = [];
  if (doc?.schemaVersion !== 1) errors.push("[data/card-basics.json] schemaVersion 要是 1");
  if (!isValidDateString(doc?.checkedAt)) errors.push("[data/card-basics.json] checkedAt 要是 YYYY-MM-DD");
  if (!Array.isArray(doc?.cards)) return [...errors, "[data/card-basics.json] cards 要是陣列"];
  const seen = new Set();
  for (const [i, c] of doc.cards.entries()) {
    const loc = `[data/card-basics.json] 第 ${i + 1} 筆（${c?.cardId ?? "沒有 cardId"}）`;
    const domains = cardDomains.get(c?.cardId);
    if (!domains) errors.push(`${loc} cardId 在 data/banks/ 找不到`);
    if (seen.has(c?.cardId)) errors.push(`${loc} cardId 重複`);
    seen.add(c?.cardId);
    for (const key of ["sourceUrl", "applyUrl"]) {
      if (key === "applyUrl" && c?.applyUrl === undefined) continue;
      if (!isHttps(c?.[key])) errors.push(`${loc} ${key} 要是 https 網址`);
      else if (domains && !domainInWhitelist(c[key], domains)) errors.push(`${loc} ${key} 不在銀行官方網域內`);
    }
    if (c?.rewardsUntil !== undefined && !isValidDateString(c.rewardsUntil)) errors.push(`${loc} rewardsUntil 要是 YYYY-MM-DD`);
    for (const key of BASICS_TEXT_FIELDS) {
      const v = c?.[key];
      if (v !== undefined && (!Array.isArray(v) || v.length === 0 || v.some((t) => typeof t !== "string" || !t.trim()))) errors.push(`${loc} ${key} 要是非空的字串陣列（沒有就不要寫）`);
    }
    // 方案成本（訂閱扣點）：看卡彈窗用它算「每月刷多少划算」
    for (const pc of c?.planCosts ?? []) {
      if (typeof pc?.plan !== "string" || !pc.plan.trim() || !(pc.points > 0) || pc.period !== "month") errors.push(`${loc} planCosts 每筆要有 plan、points（大於 0）、period: "month"`);
    }
  }
  return errors;
}

async function main() {
  const dataDir = process.argv[2] || "data";
  const errors = await validate(dataDir);

  if (errors.length === 0) {
    console.log(`驗證通過（資料目錄：${dataDir}）`);
    process.exit(0);
  }

  console.error(`驗證失敗，共 ${errors.length} 個問題（資料目錄：${dataDir}）：`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

// 僅在直接以 CLI 執行時跑 main()，被 import 時（測試）不執行。
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
