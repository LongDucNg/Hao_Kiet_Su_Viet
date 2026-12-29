// Bản dịch tiếng Anh đồng bộ đủ 167 lá bài Hào Kiệt Sử Việt (16 Archetype + 14 Staples + 4 Tứ Bất Tử + 2 Tokens)

export const CARDS_EN = Object.freeze({
  // 1. Lam Sơn (lam_son — 14)
  le_loi: { name: 'Lê Lợi', text: 'Once per turn when Normal Summoned: add 1 "Thuận Thiên Sword" from your Deck to your hand.' },
  le_loi_binh_dinh_vuong: { name: 'Lê Lợi · Pacification King', text: 'Once per turn when Normal Summoned: add 1 "Thuận Thiên Sword" from your Graveyard to your hand.' },
  le_lai: { name: 'Lê Lai', text: 'Quick Effect (Speed 2): Tribute this card; target 1 other face-up monster you control, it gains 600 ATK and 600 DEF until end of turn.' },
  nguyen_trai: { name: 'Nguyễn Trãi', text: 'Once per turn when Normal Summoned: add 1 Spell card (except "Proclamation of Victory") from your Deck to your hand.' },
  nguyen_chich: { name: 'Nguyễn Chích', text: 'Once per turn when Normal Summoned: add 1 Field Spell from your Deck to your hand.' },
  nguyen_xi: { name: 'Nguyễn Xí', text: 'Founding hero of Lam Sơn who leads the vanguard charge.' },
  nghia_quan_lam_son: { name: 'Lam Sơn Rebel', text: 'Elite freedom fighters from the Thanh Hóa highlands with fierce resolve.' },
  luu_nhan_chu_lam_son: { name: 'Lưu Nhân Chú', text: 'Once per turn when this card is Tributed: draw 1 card.' },
  binh_ngo_kiem_thanh: { name: 'Bình Ngô Sword Saint', text: 'Fusion: "Lê Lợi" + "Nguyễn Trãi". Continuous: protects "Thuận Thiên Sword" from destruction once per turn. When equipped with "Thuận Thiên Sword", this card permanently gains 200 ATK (beyond the sword\'s bonus, non-stacking).' },
  rung_lam_son: { name: 'Lam Sơn Forest', text: 'Field Spell: All monsters you control gain 200 ATK and 100 DEF.' },
  thuan_thien_kiem: { name: 'Thuận Thiên Sword', text: 'Equip Spell: Equip to 1 face-up monster you control; it gains 400 ATK and Piercing.' },
  binh_ngo_dai_cao: { name: 'Proclamation of Victory', text: 'Normal Spell (Special Win): Activate only while you control face-up "Lê Lợi", "Nguyễn Trãi", and "Thuận Thiên Sword": You win the Duel immediately!' },
  hoi_the_lung_nhai: { name: 'Lũng Nhai Oath', text: 'Normal Spell (once per turn): Add 1 Level 4 or lower Lam Sơn monster from your Deck to your hand.' },
  phuc_kich_chi_lang: { name: 'Chi Lăng Ambush', text: 'Normal Trap: When an opponent monster declares an attack: change that attacking monster to DEF and it loses 700 ATK until end of turn.' },

  // 2. Đông A (dong_a — 12)
  tran_hung_dao: { name: 'Trần Hưng Đạo', text: 'When Normal Summoned: discard 1 card; target and destroy 1 face-up opponent monster.' },
  tran_quang_khai: { name: 'Trần Quang Khải', text: 'Renowned scholar-general of the Trần Dynasty, razor-sharp in battle.' },
  tran_binh_trong: { name: 'Trần Bình Trọng', text: 'Once per turn when this card is destroyed and sent to the Graveyard: draw 1 card.' },
  tran_quoc_toan: { name: 'Trần Quốc Toản', text: 'When declaring an attack against a monster with higher ATK: this card gains 200 ATK until end of turn.' },
  tran_quoc_toan_pha_dich: { name: 'Trần Quốc Toản · Vanguard', text: 'Once per turn when declaring an attack against a monster with higher ATK: this card gains 200 ATK until end of turn.' },
  pham_ngu_lao: { name: 'Phạm Ngũ Lão', text: 'Continuous: while you control another monster, this card gains 100 ATK.' },
  pham_ngu_lao_dong_a: { name: 'Phạm Ngũ Lão · Đông A', text: 'Continuous: while you control another monster sharing a Tribe with this card, it gains 200 ATK.' },
  hao_khi_dong_a: { name: 'Đông A Heroic Spirit', text: 'Fusion: "Trần Hưng Đạo" + "Phạm Ngũ Lão". Once per turn when Fusion Summoned: target and banish 1 face-up opponent monster.' },
  binh_thu_yeu_luoc: { name: 'Art of War Treatise', text: 'Equip Spell: Equip to 1 face-up monster you control; it gains 200 ATK/DEF. Once per turn when it destroys an opponent monster by battle: draw 1 card.' },
  hich_tuong_si: { name: 'Proclamation to the Officers', text: 'Continuous Spell: Once per turn (Main Phase), pay 500 LP; target 1 face-up monster you control, it permanently gains 200 ATK (non-stacking on the same monster).' },
  dung_hop_hao_khi: { name: 'Heroic Spirit Fusion', text: 'Fusion Summon 1 Fusion Monster from your Extra Deck, using Fusion Materials from your hand or field and sending them to the Graveyard.' },
  vuon_khong_nha_trong: { name: 'Scorched Earth', text: 'Normal Trap: When an opponent monster declares an attack: destroy the opponent Field Spell (if any) and all opponent monsters lose 400 ATK until end of turn.' },

  // 3. Cổ Loa (co_loa — 8)
  dinh_bo_linh: { name: 'Đinh Bộ Lĩnh', text: 'Once per turn when Normal Summoned: target 1 Level 4 or lower monster in your Graveyard; Special Summon it in face-up DEF.' },
  dinh_dien: { name: 'Đinh Điền', text: 'Steadfast guardian of Hoa Lư, unyielding against any assault.' },
  hao_kiet_hoa_lu: { name: 'Hoa Lư Champion', text: 'Battle-hardened warrior of the ancient capital, master of sieges.' },
  cung_thu_co_loa: { name: 'Cổ Loa Crossbowman', text: 'Repeating-crossbow marksman defending the spiral fortress of Cổ Loa.' },
  thuan_binh_dai_co_viet: { name: 'Đại Cồ Việt Shieldbearer', text: 'An impenetrable wall of shields halting every enemy charge.' },
  linh_gac_dai_la: { name: 'Đại La Gatekeeper', text: 'Stalwart sentinel guarding the fortress gates.' },
  co_loa_tran_quoc_than: { name: 'Cổ Loa Guardian Deity', text: 'Fusion: "Đinh Điền" + "Đại Cồ Việt Shieldbearer". Once per turn when Fusion Summoned: change 1 face-up opponent monster to DEF and gain 300 LP.' },
  thanh_co_loa: { name: 'Cổ Loa Fortress', text: 'Field Spell: All your monsters gain 200 DEF. During your Standby Phase, if you control a monster: gain 200 LP.' },

  // 4. Bạch Đằng (bach_dang — 6)
  ngo_quyen: { name: 'Ngô Quyền', text: 'When Tribute Summoned: target and banish 1 face-up opponent monster with 1800 or less ATK.' },
  ngo_quyen_tien_ngo_vuong: { name: 'Ngô Quyền · First Ngô King', text: 'Once per turn when Tribute Summoned: all opponent monsters lose 400 ATK until end of turn.' },
  le_hoan: { name: 'Lê Hoàn', text: 'Piercing. When Normal Summoned: all opponent monsters lose 200 DEF until end of turn.' },
  thuy_quan_bach_dang: { name: 'Bạch Đằng Mariner', text: 'Master of river tides, skilled at ambushing enemy warships.' },
  song_bach_dang: { name: 'Bạch Đằng River', text: 'Field Spell: All your monsters gain 100 ATK; all opponent monsters lose 100 ATK.' },
  coc_bach_dang: { name: 'Bạch Đằng Stakes', text: 'Normal Trap: When the opponent Special Summons a monster with 1500 or more ATK: destroy that monster.' },

  // 5. Thủy Sư Đông Bộ Đầu (tran_hung_dao_fleet — 8)
  yet_kieu: { name: 'Yết Kiêu', text: 'When Normal Summoned: target 1 face-up opponent monster; change it to DEF. (Fusion Material for Twin Naval Generals)' },
  da_tuong: { name: 'Dã Tượng', text: 'Once per turn when Normal Summoned: add 1 "Yết Kiêu" from your Deck to your hand. (Fusion Material for Twin Naval Generals)' },
  tran_nhat_duat: { name: 'Trần Nhật Duật', text: 'Once per turn (Quick Effect, Speed 2): discard 1 card; target 1 face-up opponent monster and change it to face-up DEF.' },
  do_doc_dong_bo_dau: { name: 'Đông Bộ Đầu Admiral', text: 'Once per turn when Normal Summoned: target 1 face-up opponent monster; change it to DEF.' },
  thuy_binh_dong_bo_dau: { name: 'Đông Bộ Đầu Sailor', text: 'Elite river-fleet marines guarding the Đông Bộ Đầu wharf on the Red River.' },
  song_tuong_thuy_chien: { name: 'Twin Naval Generals', text: 'Fusion: "Yết Kiêu" + "Dã Tượng". Once per turn when Fusion Summoned: destroy 1 opponent Spell/Trap. Once per turn (Quick, Speed 2): target 1 face-up opponent monster; it loses 200 ATK until end of turn and changes to DEF.' },
  long_ho_bach_dang: { name: 'Dragon-Tiger of Bạch Đằng', text: 'Fusion: "Ngô Quyền" + "Trần Nhật Duật". Once per turn (Quick, Speed 2): discard 1 card; target 1 face-up opponent monster, change it to DEF and it loses 300 ATK until end of turn.' },
  thuy_tran_coc_ngam: { name: 'Submerged Stake Formation', text: 'Normal Trap (once per turn): When the opponent Special Summons a monster: that monster loses 500 ATK until end of turn.' },

  // 6. Tây Sơn (tay_son — 10)
  quang_trung: { name: 'Quang Trung', text: 'Piercing. When this card destroys an opponent monster by battle: inflict 200 damage to the opponent.' },
  hoang_de_quang_trung_ngoc_hoi: { name: 'Emperor Quang Trung · Ngọc Hồi', text: 'Piercing. Unstoppable vanguard commander who shattered the Ngọc Hồi fortifications.' },
  bui_thi_xuan: { name: 'Bùi Thị Xuân', text: 'Piercing. When this card declares an attack: it gains 100 ATK until end of turn.' },
  nguyen_nhac_tay_son: { name: 'Nguyễn Nhạc · Tây Sơn', text: 'Once per turn when Normal Summoned: add 1 "Lightning March" from your Graveyard to your hand.' },
  nguyen_lu_tay_son: { name: 'Nguyễn Lữ · Tây Sơn', text: 'Once per turn when declaring an attack against a monster: the target loses 200 DEF until end of turn.' },
  tuong_binh_tay_son: { name: 'Tây Sơn War Elephant', text: 'Armored war elephants crashing through enemy lines.' },
  phao_thu_than_cong: { name: 'Imperial Cannoneer', text: 'Thunderous artillery unit that shakes the battlefield.' },
  than_toc_tay_son: { name: 'Tây Sơn Lightning Host', text: 'Fusion: "Quang Trung" + "Bùi Thị Xuân". Piercing. Once per turn when Fusion Summoned: inflict 600 damage to the opponent.' },
  hanh_quan_than_toc: { name: 'Lightning March', text: 'Quick-Play Spell: Target 1 face-up monster you control; it gains 300 ATK until end of turn.' },
  trong_tran: { name: 'Imperial War Drum', text: 'Continuous Spell: All your monsters gain 100 ATK. During your Standby Phase: inflict 100 damage to the opponent.' },

  // 7. Thăng Long (thang_long — 7)
  ly_thai_to: { name: 'Lý Thái Tổ', text: 'Once per turn when Normal Summoned: draw 1 card and gain 400 LP.' },
  ly_thuong_kiet: { name: 'Lý Thường Kiệt', text: 'Once per turn (Quick Effect, Speed 2): pay 500 LP; target 1 face-up monster you control, it gains 200 ATK until end of turn.' },
  cam_quan_thang_long: { name: 'Thăng Long Royal Guard', text: 'Elite citadel guards who hold the line with iron discipline.' },
  ky_binh_dai_viet: { name: 'Đại Việt Cavalry', text: 'Swift light horsemen trained for devastating flanking strikes.' },
  hoang_thanh_thiet_giap: { name: 'Citadel Ironclad', text: 'Fusion: "Lê Thánh Tông" + "Thăng Long Royal Guard". Once per turn (Main Phase): discard 1 card; target and destroy 1 opponent Spell/Trap.' },
  chieu_doi_do_thang_long: { name: 'Edict on Transfer of Capital', text: 'Field Spell: Thăng Long monsters you control gain 200 ATK/DEF. Once per turn on activation: draw 1 card, then discard 1 card.' },
  chien_luy_nhu_nguyet: { name: 'Như Nguyệt Rampart', text: 'Continuous Trap: All opponent monsters lose 200 ATK.' },

  // 8. Thăng Long Văn Hiến (thang_long_van_hien — 5)
  le_thanh_tong: { name: 'Lê Thánh Tông', text: 'Once per turn (Main Phase): discard 1 card; target and destroy 1 opponent Spell/Trap.' },
  dao_duy_tu_hien_si: { name: 'Đào Duy Từ · Grand Sage', text: 'Once per turn when Normal Summoned: add 1 Continuous Spell from your Deck to your hand.' },
  quan_che_hong_duc: { name: 'Hồng Đức Regiment', text: 'Disciplined standing corps drilled under the Hồng Đức military statutes.' },
  tho_ren_duc_kiem: { name: 'Royal Swordsmith', text: 'Once per turn on FLIP: add 1 Equip Spell from your Deck to your hand.' },
  hoang_trieu_hong_duc_lenh: { name: 'Imperial Hồng Đức Decree', text: 'Fusion: "Lê Thánh Tông" + "Đào Duy Từ · Grand Sage". Once per turn when Fusion Summoned: monsters you control sharing an Element/Archetype gain 200 ATK until end of turn.' },

  // 9. Sơn Nam Myth (son_nam_myth — 7)
  lac_long_quan: { name: 'Lạc Long Quân', text: 'When Normal Summoned: target and banish 1 card in the opponent Graveyard; monsters you control sharing an Element/Archetype gain 200 ATK until end of turn.' },
  thanh_giong: { name: 'Saint Gióng', text: 'Ritual Summon with "Manifestation of Saint Gióng". Piercing. Once per turn when Ritual Summoned: target and destroy 1 opponent monster and 1 opponent Spell/Trap (both targets required).' },
  son_tinh: { name: 'Mountain Deity (Sơn Tinh)', text: 'Ritual Summon with "Tản Viên Offering". Once per turn when Ritual Summoned: destroy the opponent Field Spell (if any) and all your monsters gain 200 ATK/DEF until end of turn.' },
  au_co_tien_rong: { name: 'Âu Cơ · Immortal Mother', text: 'Ritual Summon with "Legend of Mount Tản". Once per turn when Ritual Summoned: gain 400 LP and all your monsters gain 200 DEF until end of turn.' },
  thanh_giong_hien_linh: { name: 'Manifestation of Saint Gióng', text: 'Ritual Spell (once per turn): Tribute monsters from your hand/field with total Levels ≥ 8 to Ritual Summon "Saint Gióng" from your hand.' },
  le_te_tan_vien: { name: 'Tản Viên Offering', text: 'Ritual Spell (once per turn): Tribute monsters from your hand/field with total Levels ≥ 7 to Ritual Summon "Mountain Deity (Sơn Tinh)" from your hand.' },
  truyen_thuyet_nui_tan: { name: 'Legend of Mount Tản', text: 'Ritual Spell (once per turn): Tribute monsters from your hand/field with total Levels ≥ 7 to Ritual Summon "Âu Cơ · Immortal Mother" from your hand.' },

  // 10. Văn Lang · Âu Lạc (van_lang_au_lac — 10)
  hai_ba_trung: { name: 'Trưng Sisters', text: 'Once per turn when Normal Summoned: you may Special Summon 1 Level 4 or lower monster from your hand in your chosen position (face-up ATK, face-up DEF, or face-down DEF).' },
  trieu_thi_trinh: { name: 'Lady Triệu', text: 'Piercing.' },
  nu_tuong_me_linh: { name: 'Mê Linh Commander', text: 'Fierce rebel leader of Mê Linh. (Fusion Material for Trưng Sisters Ride Out)' },
  giao_binh_giao_chi: { name: 'Giao Chỉ Spearman', text: 'Agile polearm infantry quick to strike on the front lines.' },
  an_duong_vuong_au_lac: { name: 'An Dương Vương · Âu Lạc', text: 'Once per turn when Normal Summoned: add 1 "Cổ Loa Fortress" from your Deck to your hand.' },
  lac_hau_au_co: { name: 'Lạc Marquess of Âu Cơ', text: 'Once per turn when Normal Summoned: gain 300 LP.' },
  nghia_si_van_lang: { name: 'Văn Lang Defender', text: 'Steadfast warrior of ancient Văn Lang safeguarding the realm.' },
  nhi_trung_xuat_tran: { name: 'Trưng Sisters Ride Out', text: 'Fusion: "Trưng Sisters" + "Mê Linh Commander". Piercing. Once per turn when this card destroys an opponent monster by battle: draw 1 card.' },
  than_kim_quy_tran_quoc: { name: 'Golden Tortoise Guardian', text: 'Ritual Summon with "Legend of Mount Tản". Once per turn when Ritual Summoned: protect your Field and Equip Spells from destruction until the End Phase.' },
  ao_giap_lac_viet: { name: 'Lạc Việt Armor', text: 'Equip Spell: Equip to 1 face-up monster you control; it gains 100 ATK and 500 DEF.' },

  // 11. Đại Việt Recon (dai_viet_recon — 8)
  mat_tham_dai_viet: { name: 'Đại Việt Spy', text: 'FLIP: target and destroy 1 opponent Spell/Trap.' },
  cam_tu_xuong_giang: { name: 'Xương Giang Vanguard', text: 'FLIP: target and destroy 1 opponent monster.' },
  su_gia_binh_ngo: { name: 'Bình Ngô Envoy', text: 'Once per turn on FLIP: draw 1 card.' },
  trinh_sat_bien_ai: { name: 'Frontier Scout', text: 'Resilient border scout balanced in offense and defense.' },
  mat_vu_dai_viet: { name: 'Đại Việt Intelligence Agent', text: 'Once per turn on FLIP: target 1 face-up opponent monster; change it to DEF.' },
  su_gia_thong_hieu: { name: 'Imperial Herald', text: 'Once per turn (Main Phase): discard 1 card; add 1 Quick-Play Spell from your Deck to your hand.' },
  ke_phan_gian: { name: 'Counter-Espionage', text: 'Normal Trap (once per turn): Target 1 face-up opponent monster; it loses 400 ATK until end of turn and you draw 1 card.' },
  mang_luoi_mat_tham: { name: 'Intelligence Network', text: 'Continuous Trap: During each opponent Standby Phase: inflict 200 damage to the opponent.' },

  // 12. Cần Vương Nghĩa Sĩ (can_vuong_nghia_si — 4)
  phan_dinh_phung: { name: 'Phan Đình Phùng', text: 'Once per turn (Main Phase): pay 500 LP; target 1 face-up Cần Vương monster you control, it gains 300 ATK until end of turn.' },
  nguyen_thien_thuat: { name: 'Nguyễn Thiện Thuật', text: 'Once per turn on FLIP: draw 1 card, then discard 1 card if you hold more than 5 cards.' },
  ton_that_thuyet_can_vuong: { name: 'Tôn Thất Thuyết · Cần Vương', text: 'Once per turn when Normal Summoned: Set 1 Trap from your Graveyard to your field (cannot activate this turn).' },
  hich_can_vuong_bat_khuat: { name: 'Unyielding Cần Vương Edict', text: 'Fusion: "Phan Đình Phùng" + "Tôn Thất Thuyết · Cần Vương". Once per turn when Fusion Summoned: Special Summon 1 Level 4 or lower monster from your Graveyard in face-up DEF.' },

  // 13. Universal Staples (14)
  tap_kich_dem: { name: 'Night Raid', text: 'Quick-Play Spell: Target and destroy 1 opponent Spell/Trap.' },
  ke_nghi_binh: { name: 'Feint Stratagem', text: 'Quick-Play Spell: Target 1 face-up monster on the field; change it to face-up DEF or face-down DEF.' },
  hoa_cong_pha_trai: { name: 'Fire Raid', text: 'Normal Spell: Target and destroy 1 opponent Spell/Trap, then inflict 100 damage to the opponent.' },
  loi_dinh_dot_kich: { name: 'Thunderbolt Strike', text: 'Normal Spell: Discard 1 card (cost); target and destroy 1 face-up opponent monster with 2500 or less ATK.' },
  chieu_hien_dai_si: { name: 'Summon the Wise', text: 'Normal Spell (once per turn): Draw 2 cards, then discard 1 card from your hand.' },
  hoi_sinh_hao_kiet: { name: 'Revive the Fallen Hero', text: 'Normal Spell: Target 1 monster in either Graveyard; Special Summon it to your field in face-up ATK or DEF. Fusion/Ritual monsters must have been properly summoned first.' },
  doat_luong_thao: { name: 'Seize Provisions', text: 'Normal Trap: Target and destroy 1 opponent Spell/Trap.' },
  hao_sau_thanh_cao: { name: 'Deep Moat & High Wall', text: 'Normal Trap (once per turn): When the opponent declares a direct attack: Special Summon 1 Level 4 or lower monster from your Graveyard in face-up DEF, and all face-up monsters you control permanently gain 200 DEF.' },
  luu_day_ngoai_xam: { name: 'Banish the Invaders', text: 'Normal Trap: When an opponent monster declares an attack: pay 800 LP; temporarily banish 1 face-up opponent monster until the End Phase.' },
  hon_thieng_song_nui: { name: 'Sacred Spirit of the Land', text: 'Continuous Trap (once per turn): On activation, target 1 Level 4 or lower monster in your Graveyard and Special Summon it.' },
  thien_menh_chieu: { name: 'Heavenly Mandate Decree', text: 'Counter Trap (once per turn): When the opponent activates a Trap: pay 500 LP; negate the activation and destroy it.' },
  pha_tran_than_phao: { name: 'Cannon Breaker', text: 'Counter Trap (once per turn): When the opponent activates a Spell: discard 1 card; negate the activation and destroy it.' },
  chan_dung_tien_quan: { name: 'Halt the Advance', text: 'Counter Trap (once per turn): When the opponent activates any card/effect: pay 1500 LP; negate the activation and destroy it.' },
  phan_kich_than_toc: { name: 'Swift Counterstrike', text: 'Normal Trap: When an opponent monster declares an attack: destroy all Attack Position monsters your opponent controls.' },

  // 14. Divine Independent — Four Immortals (4)
  tan_vien_son_thanh: { name: 'Mount Tản Viên Saint', text: 'Divine Spirit (requires 3 tributes to Normal Summon; cannot be targeted or destroyed by Spells/Traps). Once per turn (Main Phase): Tribute 2 other monsters you control to destroy all opponent monsters and inflict 4000 damage; this card cannot attack this turn.' },
  phu_dong_thien_vuong: { name: 'Heavenly King of Phù Đổng', text: 'Divine Spirit (requires 3 tributes to Normal Summon; cannot be targeted or destroyed by Spells/Traps). ATK/DEF equal your hand size × 1000. When the opponent summons a face-up monster: reduce its ATK (Attack Pos.) or DEF (Defense Pos.) by 2000; if reduced to 0, destroy it.' },
  chu_dong_tu_dao_hanh: { name: 'Immortal Chử Đồng Tử', text: 'Divine Spirit (requires 3 tributes to Normal Summon; cannot be targeted or destroyed by Spells/Traps). When Summoned, you may pay LP down to 100 to gain ATK/DEF equal to the LP paid. Main Phase: Pay 1000 LP to target and destroy 1 opponent monster.' },
  lieu_hanh_thanh_mau: { name: 'Holy Mother Liễu Hạnh', text: 'Supreme Divine Spirit (cannot be targeted or destroyed by Spells/Traps; cannot be revived). Must be Special Summoned from hand by tributing Mount Tản Viên Saint, Heavenly King of Phù Đổng, and Immortal Chử Đồng Tử on your field: You win the Duel immediately, and this summon cannot be negated!' },

  // 15. Thần Phù Đại Việt (than_phu — 12)
  phap_su_nguyen_minh_khong: { name: 'Archmage Nguyễn Minh Không', text: 'Master imperial sorcerer of the Lý dynasty, renowned for arcane talismans and bronze artistry.' },
  tien_nu_giang_huong: { name: 'Celestial Maiden Giáng Hương', text: 'Continuously gains 300 ATK for each "Archmage Nguyễn Minh Không" in either player\'s Graveyard.' },
  thach_sanh_tram_yeu: { name: 'Thạch Sanh the Demon Slayer', text: 'Continuously gains 500 ATK for each opponent Mythic monster on the field and in the opponent\'s Graveyard.' },
  tu_thach_giap: { name: 'Magnet Guardian Alpha', text: 'Alpha stone sentinel — one of three magnetized warriors used to summon the Magnet Sovereign.' },
  tu_thach_at: { name: 'Magnet Guardian Beta', text: 'Beta stone sentinel — one of three magnetized warriors used to summon the Magnet Sovereign.' },
  tu_thach_binh: { name: 'Magnet Guardian Gamma', text: 'Gamma stone sentinel — one of three magnetized warriors used to summon the Magnet Sovereign.' },
  tu_thach_hop_the: { name: 'Magnet Sovereign Valkyrion', text: 'Must be Special Summoned from hand by tributing Magnet Guardians Alpha, Beta, and Gamma from your hand/field. Once per turn (Main Phase): Tribute this card to Special Summon all 3 from your Graveyard.' },
  coc_tia_cau_mua: { name: 'Crimson Rain Toad', text: 'When the opponent declares an attack: discard this card from your hand to reduce battle damage you take from that battle to 0.' },
  than_phu_cong_kich: { name: 'Arcane Talisman Barrage', text: 'Activate only while you control a face-up "Archmage Nguyễn Minh Không": destroy all Spells and Traps your opponent controls.' },
  ngan_mui_phi_dao: { name: 'Thousand Spirit Daggers', text: 'Activate only while you control a face-up "Archmage Nguyễn Minh Không": target and destroy 1 opponent monster.' },
  non_la_an_than: { name: 'Illusion Conical Hats', text: 'Once per turn when the opponent declares an attack: negate the attack and summon up to 2 Illusion Hat Tokens (0/0, DEF, destroyed at End Phase).' },
  vong_kim_toa: { name: 'Golden Binding Circle', text: 'Target 1 face-up opponent monster: while this Trap remains face-up, that monster cannot attack or change battle position. Destroy this card when that monster leaves the field.' },

  // 16. Bạch Long Cơ Quan (long_co — 13)
  bach_long_giang: { name: 'White Dragon of the River', text: 'Legendary white dragon soaring over Đại Việt, wielding unmatched Level 8 destructive power (up to 3 copies).' },
  tam_dau_bach_long: { name: 'Three-Headed White Dragon', text: 'Fusion: "White Dragon of the River" × 3. Supreme three-headed fusion wielding 4500 ATK.' },
  xa_co_than_no: { name: 'Crossbow Automaton X', text: 'Type-X divine crossbow engine capable of Contact Fusion on the field with Type-Y and Type-Z units.' },
  long_dau_co: { name: 'Dragon-Head Engine Y', text: 'Type-Y dragon unit. Once per turn (Main Phase): target 1 other face-up Artificer monster you control; it gains 400 ATK and 400 DEF until end of turn.' },
  thiet_giap_xa: { name: 'Ironclad Chariot Z', text: 'Type-Z armored chariot. Once per turn (Main Phase): target 1 other face-up Artificer monster you control; it gains 600 ATK until end of turn.' },
  co_quan_xy: { name: 'Automaton Combine XY', text: 'Contact Fusion (no Fusion Spell): banish face-up X + Y you control. Once per turn: discard 1 card to destroy 1 face-up opponent Spell/Trap.' },
  co_quan_xz: { name: 'Automaton Combine XZ', text: 'Contact Fusion (no Fusion Spell): banish face-up X + Z you control. Once per turn: discard 1 card to destroy 1 face-down opponent Spell/Trap.' },
  co_quan_yz: { name: 'Automaton Combine YZ', text: 'Contact Fusion (no Fusion Spell): banish face-up Y + Z you control. Once per turn: discard 1 card to destroy 1 face-down opponent monster.' },
  co_quan_xyz: { name: 'Grand Cannon Automaton XYZ', text: 'Contact Fusion (no Fusion Spell): banish face-up X + Y + Z you control. Once per turn: discard 1 card to target and destroy any 1 card your opponent controls.' },
  chua_te_long_toc: { name: 'Lord of the Dragon Clan', text: 'Continuous: while face-up on the field, neither player can target Mythic monsters with card effects.' },
  sao_goi_rong: { name: 'Flute of Dragon Calling', text: 'Once per turn while you control face-up "Lord of the Dragon Clan": Special Summon up to 2 Mythic monsters from your hand.' },
  bao_liet_long_tuc: { name: 'White Dragon Burst Stream', text: 'Activate only while you control face-up "White Dragon of the River": destroy all opponent monsters; "White Dragon of the River" cannot attack this turn.' },
  doc_trung_diet_binh: { name: 'Plague Virus Ambush', text: 'Tribute 1 face-up monster you control with 1500 or less ATK: destroy all face-up opponent monsters with 1500 or more ATK and discard all monsters with 1500 or more ATK from opponent\'s hand.' },

  // 17. Hảo Hán Đỏ Đen (hao_han — 12)
  thach_nhan_pha_tran: { name: 'Stone Sentinel Jinzo', text: 'Continuous: while face-up on the field, Traps cannot be activated and all face-up Traps on both fields are negated.' },
  hac_long_da_trach: { name: 'Black Dragon of Dạ Trạch', text: 'Fierce crimson-eyed black dragon lurking in the Dạ Trạch marshes, brimming with fierce potential.' },
  rong_con: { name: 'Hatchling Dragon', text: 'A young dragon brimming with latent power — capable of evolving into the Millennial Dragon through time magic.' },
  ong_but_thoi_gian: { name: 'Sage of Time', text: 'Once per turn (Main Phase): toss a coin. Heads: destroy all opponent monsters (evolving Hatchling Dragon into Millennial Dragon from Extra). Tails: destroy all your monsters and take half their total ATK as damage.' },
  thien_nien_long: { name: 'Millennial Dragon', text: 'Fusion: "Hatchling Dragon" + "Sage of Time". An ancient dragon awakened by the flow of a thousand years.' },
  hoa_kiem_si: { name: 'Flame Swordsman', text: 'Fusion: "Flame Spirit" + "Forest Broadsword". A blazing swordsman who cleaves through the frontline.' },
  hoa_linh: { name: 'Flame Spirit', text: 'Ancient spirit wielding ancestral fire, Fusion material for Flame Swordsman.' },
  dao_khach_son_lam: { name: 'Forest Broadsword', text: 'Wandering mountain blade master, Fusion material for Flame Swordsman.' },
  dan_trau_co_lau: { name: 'Reed-Flag Buffalo Herd', text: 'Quick-Play (once per turn): summon up to 4 Buffalo Tokens (0/0, DEF, cannot be tributed for Normal Summon); you cannot Normal Summon this turn.' },
  xuc_xac_may_man: { name: 'Graceful Dice', text: 'Quick-Play Spell: roll a 6-sided die; all face-up monsters you control gain ATK and DEF equal to the result × 100 until end of turn.' },
  xuc_xac_doat_menh: { name: 'Skull Dice', text: 'Normal Trap: roll a 6-sided die; all face-up opponent monsters lose ATK and DEF equal to the result × 100 until end of turn.' },
  cuop_trai: { name: 'Camp Plunder', text: 'Normal Spell (once per turn): pay 1000 LP; target 1 Level 6 or lower monster in your opponent\'s Graveyard and Special Summon it to your field in ATK.' },

  // 18. Âm Ty Địa Phủ (am_ty — 13)
  cu_linh_hoa_nguc: { name: 'Infernal Lava Golem', text: 'Must be Special Summoned from hand to your OPPONENT\'s field by tributing 2 opponent monsters (uses your Normal Summon). Each Standby Phase of its controller: that controller takes 1000 damage.' },
  thuong_luong_bat_tu: { name: 'Immortal River Serpent', text: 'Once per turn when destroyed and sent to the Graveyard: pay 1000 LP to Special Summon this card from your Graveyard in face-up DEF.' },
  quy_su_doi_no: { name: 'Debt-Collector Wraith', text: 'Once per turn when destroyed and sent to the Graveyard: force the opponent to discard 1 random card from their hand.' },
  da_xoa_khoan_hon: { name: 'Soul-Piercing Yaksha', text: 'If all monsters your opponent controls are face-up with 1600 or more ATK, this card can attack your opponent directly.' },
  hang_quan_tai: { name: 'Row of Coffins', text: 'Continuous Spell: each time an opponent monster is sent to the Graveyard, inflict 300 LP damage to the opponent.' },
  banh_xe_luan_hoi: { name: 'Wheel of Samsara', text: 'Continuous Trap: target 1 face-up opponent monster; it cannot attack or change position, and during each of your Standby Phases inflict 500 damage to the opponent. Destroy if that monster leaves the field.' },
  xich_am_hon: { name: 'Soul-Binding Chains', text: 'Continuous Trap: Special Summon this card to your Monster Zone in DEF (0 ATK / 3000 DEF, cannot attack).' },
  so_sinh_tu_d: { name: 'Ledger of Fate · Letter D', text: 'Continuous Trap (D-E-A-T-H): while face-up, at the end of each opponent turn automatically places Death Talismans E → A → T → H from hand/deck. Complete all 5 to win! If any leaves the field, send all to GY.' },
  tu_phu_e: { name: 'Death Talisman · Letter E', text: 'Second letter of D-E-A-T-H (max 1 copy). Cannot be played manually; placed face-up automatically by "Ledger of Fate · Letter D".' },
  tu_phu_a: { name: 'Death Talisman · Letter A', text: 'Third letter of D-E-A-T-H (max 1 copy). Cannot be played manually; placed face-up automatically by "Ledger of Fate · Letter D".' },
  tu_phu_t: { name: 'Death Talisman · Letter T', text: 'Fourth letter of D-E-A-T-H (max 1 copy). Cannot be played manually; placed face-up automatically by "Ledger of Fate · Letter D".' },
  tu_phu_h: { name: 'Death Talisman · Letter H', text: 'Fifth and final letter of D-E-A-T-H (max 1 copy). Cannot be played manually; having all 5 face-up wins the Duel immediately!' },
  phan_quan_giu_so: { name: 'Underworld Judge Necrofear', text: 'Must be Special Summoned from hand by banishing 3 Underworld monsters from your Graveyard. Once per turn when destroyed and sent to GY: take control of 1 face-up opponent monster.' },

  // 19. Ngũ Hành Thần Tướng (ngu_hanh_than_tuong — 13)
  kim_than_tuong: { name: 'Metal Elemental Hero', text: 'Once per turn when Normal Summoned: search 1 "Heroic Spirit Fusion" from your Deck to your hand.' },
  moc_than_tuong: { name: 'Wood Elemental Hero', text: 'Once per turn when destroyed: you can Special Summon 1 Level 4 or lower "Five Elements Hero" monster from your hand.' },
  thuy_than_tuong: { name: 'Water Elemental Hero', text: 'Once per turn when Summoned: draw 1 card, then discard 1 card from your hand.' },
  hoa_than_tuong: { name: 'Fire Elemental Hero', text: 'When this card destroys an opponent monster by battle: inflict 300 damage to your opponent.' },
  tho_than_tuong: { name: 'Earth Elemental Hero', text: 'Once per turn, this card cannot be destroyed by battle.' },
  loi_kiem_than_tuong: { name: 'Thunderblade Elemental Hero', text: 'Fusion: Metal + Fire Elemental Hero. Piercing. Continuous: gains 300 ATK for each other face-up "Five Elements Hero" monster on the field (either side).' },
  sam_lam_than_tuong: { name: 'Forest Elemental Hero', text: 'Fusion: Wood + Water Elemental Hero. During each of your Standby Phases: gain 300 LP.' },
  dung_nham_than_tuong: { name: 'Magma Elemental Hero', text: 'Fusion: Fire + Earth Elemental Hero. Once per turn when Summoned: target and destroy 1 Defense Position monster your opponent controls.' },
  hoa_duc_than_tuong: { name: 'Flamewing Elemental Hero', text: 'Fusion: Wood + Fire Elemental Hero. When this card destroys an opponent monster by battle and sends it to the GY: inflict damage equal to its original ATK.' },
  ngu_hanh_chi_ton: { name: 'Supreme Five Elements Hero', text: 'Fusion: Metal + Wood + Water + Fire + Earth Elemental Hero. Continuous: cannot be destroyed by opponent card effects.' },
  hieu_trieu_than_tuong: { name: 'Hero Emergency Call', text: 'Normal Spell (once per turn): search 1 "Five Elements Hero" monster from your Deck to your hand.' },
  ngu_hanh_tran: { name: 'Five Elements Citadel', text: 'Field Spell: when a "Five Elements Hero" monster you control attacks a monster with higher ATK, it gains 500 ATK during battle.' },
  ho_tuong: { name: 'Hero Guard', text: 'Normal Trap: when a "Five Elements Hero" monster you control is targeted for an attack, negate that attack.' },

  // 20. Ngũ Linh Thần Tổ (ngu_linh_than_to — 5)
  ngu_linh_than_thu: { name: 'Divine Crown · Five Ancestors', text: 'Head Piece (max 1 copy). Assemble all 5 pieces in your hand to win immediately (2v2: team wins)! Once per turn when Normal Summoned: search 1 Five Ancestors piece from your Deck to hand, then discard 1 non-piece card.' },
  ngu_linh_long_huu: { name: 'Right Dragon · Five Ancestors', text: 'Right Arm Piece (max 1 copy). Once per turn when destroyed by battle: return this card to your hand.' },
  ngu_linh_lan_ta: { name: 'Left Qilin · Five Ancestors', text: 'Left Arm Piece (max 1 copy). Once per turn when sent from the field to the Graveyard: draw 1 card.' },
  ngu_linh_quy_huu: { name: 'Right Tortoise · Five Ancestors', text: 'Right Leg Piece (max 1 copy). Once per turn when opponent attacks: discard this card from hand to negate battle damage from that attack.' },
  ngu_linh_phuong_ta: { name: 'Left Phoenix · Five Ancestors', text: 'Left Leg Piece (max 1 copy). Once per turn when Summoned: look at and reorder the top 2 cards of your Deck.' },

  // Tokens
  token_trau_co_lau: { name: 'Buffalo Token', text: 'Illusion Token summoned by Reed-Flag Buffalo Herd. Vanishes when it leaves the field.' },
  token_non_la: { name: 'Illusion Hat Token', text: 'Illusion Token summoned by Illusion Conical Hats. Destroyed at the End Phase.' }
});
