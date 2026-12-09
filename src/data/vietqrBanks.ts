// Ngân hàng nhận chuyển khoản VietQR (nguồn: https://api.vietqr.io/v2/banks, chỉ giữ loại transferSupported).
// [BIN, tên ngắn, tên đầy đủ, file logo trên cdn.vietqr.io/img]
const LIST: [string, string, string, string][] = [
  ['970436', 'Vietcombank', 'Ngân hàng TMCP Ngoại Thương Việt Nam', 'VCB'],
  ['970415', 'VietinBank', 'Ngân hàng TMCP Công thương Việt Nam', 'ICB'],
  ['970418', 'BIDV', 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', 'BIDV'],
  ['970405', 'Agribank', 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam', 'VBA'],
  ['970407', 'Techcombank', 'Ngân hàng TMCP Kỹ thương Việt Nam', 'TCB'],
  ['970422', 'MB Bank', 'Ngân hàng TMCP Quân đội', 'MB'],
  ['970416', 'ACB', 'Ngân hàng TMCP Á Châu', 'ACB'],
  ['970432', 'VPBank', 'Ngân hàng TMCP Việt Nam Thịnh Vượng', 'VPB'],
  ['970423', 'TPBank', 'Ngân hàng TMCP Tiên Phong', 'TPB'],
  ['970403', 'Sacombank', 'Ngân hàng TMCP Sài Gòn Thương Tín', 'SACOMBANK'],
  ['970437', 'HDBank', 'Ngân hàng TMCP Phát triển TP.HCM', 'HDB'],
  ['970441', 'VIB', 'Ngân hàng TMCP Quốc tế Việt Nam', 'VIB'],
  ['970443', 'SHB', 'Ngân hàng TMCP Sài Gòn - Hà Nội', 'SHB'],
  ['970426', 'MSB', 'Ngân hàng TMCP Hàng Hải', 'MSB'],
  ['970448', 'OCB', 'Ngân hàng TMCP Phương Đông', 'OCB'],
  ['970440', 'SeABank', 'Ngân hàng TMCP Đông Nam Á', 'SEAB'],
  ['970431', 'Eximbank', 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam', 'EIB'],
  ['970449', 'LPBank', 'Ngân hàng TMCP Lộc Phát Việt Nam', 'LPBANK'],
  ['970454', 'Bản Việt (BVBank)', 'Ngân hàng TMCP Bản Việt', 'VCCB'],
  ['970429', 'SCB', 'Ngân hàng TMCP Sài Gòn', 'SCB'],
  ['970428', 'Nam A Bank', 'Ngân hàng TMCP Nam Á', 'NAB'],
  ['970409', 'Bac A Bank', 'Ngân hàng TMCP Bắc Á', 'BAB'],
  ['970412', 'PVcomBank', 'Ngân hàng TMCP Đại Chúng Việt Nam', 'PVCB'],
  ['970425', 'ABBANK', 'Ngân hàng TMCP An Bình', 'ABB'],
  ['970427', 'VietABank', 'Ngân hàng TMCP Việt Á', 'VAB'],
  ['970430', 'PGBank', 'Ngân hàng TMCP Thịnh vượng và Phát triển', 'PGB'],
  ['970433', 'VietBank', 'Ngân hàng TMCP Việt Nam Thương Tín', 'VIETBANK'],
  ['970438', 'BaoVietBank', 'Ngân hàng TMCP Bảo Việt', 'BVB'],
  ['970452', 'KienlongBank', 'Ngân hàng TMCP Kiên Long', 'KLB'],
  ['970419', 'NCB', 'Ngân hàng TMCP Quốc Dân', 'NCB'],
  ['970400', 'Saigonbank', 'Ngân hàng TMCP Sài Gòn Công Thương', 'SGICB'],
  ['970414', 'MBV', 'Ngân hàng TNHH MTV Việt Nam Hiện Đại', 'MBV'],
  ['970444', 'Vietcombank Neo', 'Ngân hàng TNHH MTV Ngoại thương Công nghệ số', 'VCBNeo'],
  ['970424', 'Shinhan Bank', 'Ngân hàng TNHH MTV Shinhan Việt Nam', 'SHBVN'],
  ['970446', 'Co-opBank', 'Ngân hàng Hợp tác xã Việt Nam', 'COOPBANK'],
  ['546034', 'CAKE by VPBank', 'Ngân hàng số CAKE by VPBank', 'CAKE'],
  ['546035', 'Ubank by VPBank', 'Ngân hàng số Ubank by VPBank', 'Ubank'],
  ['963388', 'Timo', 'Ngân hàng số Timo by Bản Việt', 'TIMO'],
  ['668888', 'KBank', 'Ngân hàng Kasikornbank', 'KBank'],
  ['422589', 'CIMB', 'Ngân hàng TNHH MTV CIMB Việt Nam', 'CIMB'],
  ['970457', 'Woori Bank', 'Ngân hàng TNHH MTV Woori Việt Nam', 'WVN'],
  ['970434', 'Indovina Bank', 'Ngân hàng TNHH Indovina', 'IVB'],
];
export type VietQrBank = { bin: string; name: string; fullName: string; logo: string };
export const VIETQR_BANKS: VietQrBank[] = LIST.map(([bin, name, fullName, logo]) => ({ bin, name, fullName, logo: `https://cdn.vietqr.io/img/${logo}.png` }));
/** BANK_ID có thể là BIN (970416) hoặc mã chữ cũ (acb, vcb): tìm ngân hàng tương ứng. */
export const findBank = (id: string | undefined) => {
  const v = String(id || '').trim().toLowerCase();
  return VIETQR_BANKS.find(b => b.bin === v || b.name.toLowerCase() === v || b.logo.toLowerCase().endsWith(`/${v}.png`));
};
