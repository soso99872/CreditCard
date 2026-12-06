// 攻略頁（文章頁、攻略中心）頁首的「我的卡」張數徽章，寫法同我的卡頁（src/mycards/page.mjs）。卡片核對日是內部資訊，018 起不上畫面。
import { userStore } from "../data/user-store.mjs";

export async function updateNav(data, today) {
  const count = (await userStore.myCards.list()).filter((id) => data.cards.some((c) => c.id === id)).length;
  const badge = document.getElementById("toolbar-my-cards-count");
  badge.textContent = String(count);
  badge.hidden = count === 0;
}
