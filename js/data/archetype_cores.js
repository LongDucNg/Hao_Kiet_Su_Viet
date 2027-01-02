// Danh sách lá lõi (coreCards) cho đủ 16 Archetype & bộ lọc chống trộn lá vô dụng khi ghép archetype phụ

export const ARCHETYPE_CORE_CARDS = Object.freeze({
  lam_son: ['le_loi', 'nguyen_trai', 'thuan_thien_kiem', 'rung_lam_son', 'nghia_quan_lam_son', 'le_lai'],
  dong_a: ['tran_hung_dao', 'pham_ngu_lao', 'tran_quoc_toan', 'binh_thu_yeu_luoc', 'dung_hop_hao_khi'],
  co_loa: ['an_duong_vuong_au_lac', 'thanh_co_loa', 'cung_thu_co_loa', 'thuan_binh_dai_co_viet', 'dung_hop_hao_khi'],
  bach_dang: ['ngo_quyen', 'yet_kieu', 'da_tuong', 'song_bach_dang', 'coc_bach_dang', 'dung_hop_hao_khi'],
  tay_son: ['quang_trung', 'bui_thi_xuan', 'tuong_binh_tay_son', 'phao_thu_than_cong', 'dung_hop_hao_khi'],
  thang_long: ['ly_thuong_kiet', 'ly_thai_to', 'chieu_doi_do_thang_long', 'cam_quan_thang_long'],
  son_nam_myth: ['thanh_giong', 'thanh_giong_hien_linh', 'son_tinh', 'le_te_tan_vien', 'lac_long_quan', 'au_co_tien_rong'],
  dai_viet_recon: ['mat_tham_dai_viet', 'cam_tu_xuong_giang', 'trinh_sat_bien_ai', 'mang_luoi_mat_tham'],
  van_lang_au_lac: ['hai_ba_trung', 'nu_tuong_me_linh', 'giao_binh_giao_chi', 'nghia_si_van_lang', 'dung_hop_hao_khi'],
  tran_hung_dao_fleet: ['do_doc_dong_bo_dau', 'thuy_binh_dong_bo_dau', 'thuy_tran_coc_ngam', 'dung_hop_hao_khi'],
  can_vuong_nghia_si: ['phan_dinh_phung', 'ton_that_thuyet_can_vuong', 'nguyen_thien_thuat', 'dung_hop_hao_khi'],
  thang_long_van_hien: ['le_thanh_tong', 'quan_che_hong_duc', 'dao_duy_tu_hien_si', 'hoang_trieu_hong_duc_lenh'],
  than_phu: ['phap_su_nguyen_minh_khong', 'tien_nu_giang_huong', 'tu_thach_giap', 'tu_thach_at', 'tu_thach_binh', 'tu_thach_hop_the', 'coc_tia_cau_mua', 'than_phu_cong_kich', 'ngan_mui_phi_dao'],
  long_co: ['xa_co_than_no', 'long_dau_co', 'thiet_giap_xa', 'bach_long_giang', 'chua_te_long_toc', 'sao_goi_rong', 'dung_hop_hao_khi'],
  hao_han: ['hac_long_da_trach', 'trung_rong_da_trach', 'hac_thiet_long', 'thiet_si_hac_long', 'xich_diem_long', 'au_long_lua', 'rong_con', 'thach_nhan_pha_tran', 'ong_but_thoi_gian', 'hac_long_linh_thi', 'long_vuong_hoi_trieu', 'xuc_xac_may_man', 'dung_hop_hao_khi'],
  am_ty: ['so_sinh_tu_d', 'tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h', 'cu_linh_hoa_nguc', 'thuong_luong_bat_tu', 'da_xoa_khoan_hon', 'xich_am_hon', 'phan_quan_giu_so'],
  ngu_hanh_than_tuong: ['kim_than_tuong', 'moc_than_tuong', 'thuy_than_tuong', 'hoa_than_tuong', 'tho_than_tuong', 'hieu_trieu_than_tuong', 'ngu_hanh_tran', 'ho_tuong', 'dung_hop_hao_khi'],
  ngu_linh_than_to: ['ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu', 'ngu_linh_phuong_ta']
});

// Các lá phụ thuộc combo tên riêng / Nghi lễ / D-E-A-T-H — KHÔNG trộn từ archetype phụ để tránh lá chết trên tay
export const SUPPORT_EXCLUDED_IDS = Object.freeze(new Set([
  'binh_ngo_dai_cao', 'le_loi_binh_dinh_vuong',
  'thanh_giong', 'thanh_giong_hien_linh', 'son_tinh', 'le_te_tan_vien',
  'tu_thach_hop_the', 'than_phu_cong_kich', 'ngan_mui_phi_dao',
  'sao_goi_rong', 'bao_liet_long_tuc', 'dung_hop_hao_khi',
  'so_sinh_tu_d', 'tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h', 'phan_quan_giu_so',
  'hieu_trieu_than_tuong', 'ngu_hanh_tran', 'ho_tuong',
  'ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu', 'ngu_linh_phuong_ta',
  'tho_ren_duc_kiem', 'dao_duy_tu_hien_si', 'an_duong_vuong_au_lac',
  'hac_long_dien_anh', 'hac_long_linh_thi', 'hong_ngoc_phu', 'long_trao', 'long_hon_troi_day', 'hac_long_tro_lai', 'xich_long_toa', 'trung_rong_da_trach', 'hac_thiet_long', 'thiet_si_hac_long', 'au_long_lua'
]));
