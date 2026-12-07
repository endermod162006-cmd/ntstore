# T-clothes — Color System

Phiên bản 1.0 · Phạm vi: storefront và các giao diện tài khoản, chat, quản trị dùng chung hệ màu. Đây là quy chuẩn được cung cấp trong brief; các biến thể đậm và token trạng thái là lựa chọn đã định nghĩa để bảo đảm khả năng đọc.

## Định hướng

Tối giản, hiện đại, tươi sáng và mềm mại. Ngọc lục bảo giữ vai trò nhận diện; ngọc bích và ngọc lam hỗ trợ; hồng phấn tạo điểm nhấn mềm; xanh lục non biểu thị trạng thái tích cực. Nền trung tính sáng giúp ảnh sản phẩm nổi bật. Không tạo theme riêng theo danh mục hoặc vai trò.

## Bảng màu thương hiệu

| Tên | HEX | CSS token | Vai trò |
|---|---|---|---|
| Ngọc lục bảo | `#0F9D7A` | `--brand-emerald` | Nhận diện, logo, chi tiết và điểm nhấn |
| Ngọc bích | `#31B39B` | `--brand-jade` | Trạng thái chọn, icon và chi tiết đồ họa |
| Ngọc lam | `#5CC8C0` | `--brand-turquoise` | Hero, highlight và thông tin hỗ trợ |
| Hồng phấn | `#F4A7C5` | `--brand-pink` | Nền ưu đãi nhẹ, nhãn mới, điểm nhấn cảm xúc |
| Xanh lục non | `#8FD6A3` | `--brand-green` | Trạng thái tích cực, còn hàng |

## Màu trung tính, hành động và trạng thái

| Vai trò | HEX / tham chiếu | CSS token |
|---|---|---|
| Nền chính | `#F7FBF9` | `--bg-primary` |
| Nền phụ | `#EAF6F1` | `--bg-secondary` |
| Card và header | `#FFFFFF` | `--surface-card` |
| Viền nhẹ | `#CFE4DA` | `--border-subtle` |
| Viền điều khiển | `#607F73` | `--border-control` |
| Chữ chính | `#16352C` | `--text-primary` |
| Chữ phụ gốc, chỉ tham chiếu | `#5F7A71` | `--text-secondary-original` |
| Chữ phụ sử dụng | `#526D64` | `--text-secondary` |
| CTA chính | `#0B7F61` | `--accent-primary` |
| Hover / link | `#086B52` | `--accent-hover`, `--focus-ring` |
| Active | `#08674F` | `--accent-active` |
| Chữ trên CTA | `#FFFFFF` | `--on-accent` |
| Nền chọn nhẹ | `#EAF6F1` | `--accent-soft` |
| Màu ưu đãi / yêu thích | `#9D174D` trên `#FDE7EF` | `--promo-text`, `--promo-bg` |
| Thành công | `#166534` trên `#E6F6E9` | `--success-text`, `--success-bg` |
| Thông tin | `#155E63` trên `#DDF5F2` | `--info-text`, `--info-bg` |
| Cảnh báo | `#92400E` trên `#FEF3C7` | `--warning-text`, `--warning-bg` |
| Lỗi | `#B42318` trên `#FEE4E2` | `--danger-text`, `--danger-bg` |
| Vô hiệu hóa | `#526D64` trên `#E3ECE7` | `--disabled-text`, `--disabled-bg` |

## Phân bổ và cách dùng

- **60%** nền sáng (`--bg-primary`, trắng), tạo khoảng thở.
- **30%** bề mặt trắng/mint nhạt (`--surface-card`, `--bg-secondary`) cho header, hero, card, footer.
- **10%** tổng điểm nhấn; emerald là màu nhấn chính, jade/turquoise/pink/green dùng tiết chế. Đây là tỷ lệ thị giác, không phải tỷ lệ pixel cứng và không áp dụng lên ảnh sản phẩm.
- CTA dùng emerald đậm và chữ trắng. Không dùng emerald gốc `#0F9D7A` làm nền nút chữ trắng cỡ thường.
- Card cùng cấp đồng nhất nền trắng, viền nhẹ và shadow dịu. Giá thường dùng chữ chính; giá giảm dùng `--promo-text`, chỉ khi có giá gốc hợp lệ.
- Icon yêu thích khi chọn dùng `--promo-text` và trạng thái truy cập được (`aria-pressed`), không chỉ đổi màu.
- Input dùng nền trắng, viền điều khiển rõ, focus ring và thông báo lỗi có chữ/icon.
- Hồng không phủ toàn trang; vàng và đỏ chỉ dành cho trạng thái cảnh báo/lỗi.
- Mạng xã hội, phương thức thanh toán và ảnh sản phẩm giữ màu nguyên bản của thương hiệu bên thứ ba.

## Tương phản và khả năng tiếp cận

Mục tiêu WCAG 2.2 AA: chữ thường tối thiểu 4.5:1, chữ lớn 3:1, đường viền điều khiển/đồ họa cần thiết tối thiểu 3:1 với màu kề. Mã màu tính theo HEX sRGB, chưa tính alpha hay ảnh nền; kiểm tra lại trên giao diện render.

| Cặp màu | Tỷ lệ xấp xỉ | Kết quả chữ thường |
|---|---:|---|
| Trắng / emerald `#0F9D7A` | 3.43:1 | Không đạt |
| Trắng / CTA `#0B7F61` | 4.97:1 | Đạt |
| Trắng / hover `#086B52` | 6.49:1 | Đạt |
| Chữ phụ gốc / nền chính | 4.46:1 | Không đạt |
| Chữ phụ sử dụng / nền phụ | 5.08:1 | Đạt |
| Chữ phụ sử dụng / card trắng | 5.63:1 | Đạt |
| Chữ chính / jade | 5.10:1 | Đạt |
| Chữ chính / turquoise | 6.63:1 | Đạt |
| Chữ chính / hồng phấn | 7.08:1 | Đạt |
| Chữ chính / xanh non | 7.80:1 | Đạt |

Không dùng màu làm tín hiệu duy nhất. Trên nền tối, chọn focus ring sáng tương phản riêng. Viền nhẹ chỉ dùng trang trí; input và điều khiển dùng viền nhận biết được.

## Nơi lưu token

CSS variables dùng chung được khai báo tại [`src/styles/tokens.css`](src/styles/tokens.css) và nạp trước stylesheet ứng dụng. Component dùng token ngữ nghĩa, không rải mã HEX. Khi cần màu mới, bổ sung token và tài liệu này trước khi sử dụng.

## Kiểm duyệt trước khi mở rộng

- [ ] Nền sáng chiếm ưu thế; card cùng cấp đồng nhất.
- [ ] CTA, link, hover, active, disabled và focus dùng đúng token.
- [ ] Sale, hết hàng, lỗi và thành công có chữ hoặc icon kèm theo màu.
- [ ] Chữ trên hero, badge, input và footer đủ tương phản.
- [ ] Customer, Staff và Owner cùng dùng hệ màu.
- [ ] Không có HEX rải rác trong component, ngoài nội dung tài sản thương hiệu bên thứ ba.
