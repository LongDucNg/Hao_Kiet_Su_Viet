# ⚔️ Hào Kiệt Sử Việt — Imperial Art Card

Game đấu bài chiến thuật lấy cảm hứng từ lịch sử & thần thoại Việt Nam theo phong cách **Imperial Art** (trống đồng Đông Sơn, sắc đỏ son – vàng kim), xây dựng hoàn toàn bằng **Vanilla HTML, CSS và JavaScript (ES Modules)** không dùng framework hay build tool.

🌐 **Chơi trực tiếp:** [https://imperialartcard.web.app](https://imperialartcard.web.app)

---

## ✨ Tính năng nổi bật

- **185 lá bài bản sắc Việt Nam** thuộc **18 Archetype** + **14 Đa dụng Hoàng Triều (Staples)** + **4 Thần Minh (Tứ Bất Tử)** + **5 mảnh Ngũ Linh Thần Tổ (Thắng tức thì)**, hỗ trợ song ngữ **Việt / Anh (VI–EN)**.
- **Luật đấu bài cổ điển đầy đủ:** 6 giai đoạn (`DP → SP → M1 → BP → M2 → EP`), Triệu hồi Thường / Hiến tế / Lật (Flip) / Đặc biệt / Dung hợp (Fusion & Contact Fusion) / Nghi lễ (Ritual) / Thần Minh, chuỗi **Chain LIFO (Tốc độ phép 1–3)**, Battle Replay, Fizzle khi rời sân giữa chuỗi, nút kích hoạt làm mờ kèm lý do chi tiết.
- **Hai chế độ thi đấu chính:**
  - **1vs1 (BO3 + Side Deck):** Đấu với AI 4 cấp độ hoặc PvP Online qua mã phòng / link mời, Oẳn tù tì 30s, đồng hồ lượt 90s + 3 phút dự phòng.
  - **2vs2 Tag Duel (Co-op 2P vs 2AI & PvP 4 Người):** Sân mở rộng 6 ô Quái + 6 ô Phép/Bẫy mỗi đội, 4 bảng LP 8000, thứ tự lượt `1A → 2A → 1B → 2B`, khóa Battle Phase 3 lượt đầu, đồng bộ Online thời gian thực.
- **AI 4 tầng công bằng 100% (`Dễ / Thường / Khó / Thử thách`):** Không nhìn bài ẩn, không buff chỉ số lậu; chạy nền trong **Web Worker** (≤ 2 giây/quyết định) với tìm kiếm nhiều nước, Transposition Cache, ghép cặp chiến đấu 5v5, bộ giải Lethal đa đòn, kỷ luật giữ Bẫy & thích ứng Side Deck BO3.
- **Trải nghiệm & Lưu trữ:** Đồng bộ **Firebase Realtime Database** + **Firebase Auth** (tài khoản + khách nhập mã phòng), tự khôi phục ván đấu khi tải lại trang (F5), hiệu ứng điện ảnh cho Thần Minh & Ngũ Linh, hỗ trợ responsive mobile.

---

## 🗂️ Kiến trúc thư mục

```text
├── index.html             # Giao diện gốc & ES Module importmap
├── css/                   # Giao diện bàn đấu 3 cột, khung bài, VFX, mobile
├── assets/                # Hình nền, biểu tượng, mặt sau trống đồng
├── database.rules.json    # Quy tắc bảo mật Firebase Realtime Database
├── firebase.json          # Cấu hình Firebase Hosting & RTDB
├── js/
│   ├── engine/            # Lõi luật đấu thuần (1vs1 & 2vs2), tách biệt hoàn toàn DOM
│   ├── ai/                # AI 4 tầng, PIMC Belief, Combos 18 archetype & Web Worker
│   ├── data/              # Dữ liệu 185 lá bài, 18 archetype, bộ bài mẫu, i18n EN
│   ├── net/               # Đồng bộ phòng đấu Online 1vs1 & 2vs2 qua Firebase RTDB
│   └── ui/                # Render bàn đấu, hàng đợi AnimationQueue, VFX, âm thanh
└── tests/                 # Bộ kiểm thử tự động 126 test case (Engine, 185 lá, AI, 2vs2)
```

---

## 🚀 Chạy cục bộ & Kiểm thử

1. **Chạy web cục bộ** (bằng bất kỳ static server nào, ví dụ `npx serve .` hoặc VS Code Live Server):
   ```bash
   npx serve .
   ```
2. **Chạy toàn bộ 126 bài kiểm thử tự động (Node.js ≥ 18):**
   ```bash
   node tests/engine.test.js
   ```
3. **Deploy lên Firebase Hosting & Realtime Database Rules:**
   ```bash
   firebase deploy
   ```
