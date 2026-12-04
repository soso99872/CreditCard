// 攻略頁（文章頁、攻略中心）頁首的兩個活標籤：「我的卡」張數徽章、卡片資料核對日。寫法同我的卡頁（src/mycards/page.mjs），三頁導覽看起來一致。
// 核對日加「卡片資料」前綴：這是找卡頁用的卡片資料最近一次核對，跟文章自己的「本文 M/D 核對」不是同一個日期。
import { userStore } from "../data/user-store.mjs";
import { latestCheckedAt, checkedAtBadge } from "../ui/footer.mjs";

export async function updateNav(data, today) {
  const count = (await userStore.myCards.list()).filter((id) => data.cards.some((c) => c.id === id)).length;
  const badge = document.getElementById("toolbar-my-cards-count");
  badge.textContent = String(count);
  badge.hidden = count === 0;
  const checked = document.getElementById("checked-at");
  const b = checkedAtBadge(latestCheckedAt(data.cards, today), today);
  checked.hidden = !b;
  checked.textContent = b ? `卡片資料 ${b.text}` : "";
  checked.dataset.level = b ? b.level : "";
}
