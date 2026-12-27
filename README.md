# 東京上陸

六隻怪獸搶一座東京的桌遊，2 到 6 人。丟骰子、打對手、買卡片，先拿到 20 分或活到最後就贏。一個人對電腦，或開房間把連結傳給朋友一起玩。

純靜態網頁，沒有伺服器、不存資料。本機要用 http 開（直接點檔案開不起來）。

- `game.js` 規則，唯一一份
- `table.js` 桌子和每個動作、`pieces.js` 立牌、骰子、卡片這些零件
- `ui.js` 文字、按鈕、每件事怎麼演，`sound.js` 聲音，`net.js` 開房間，`main.js` 串起來
- `vendor/` three.js（MIT）、PeerJS 1.5.5（MIT）
- 配樂是 Of Far Different Nature 的 Recorder Jam（CC0，opengameart.org/content/recorder-jam）；音效用 Kenney 的賭場包和撞擊包（CC0），木琴、撥弦、彈簧聲是程式算的；字體是 Noto Serif TC 和 Dela Gothic One（OFL）
