export const FOOTER_GROUPS = Object.freeze([
  {
    key: 'support',
    title: 'Hỗ trợ khách hàng',
    links: [
      { label: 'Trung tâm trợ giúp', path: '/trung-tam-tro-giup' },
      { label: 'Hướng dẫn mua hàng', path: '/huong-dan-mua-hang' },
      { label: 'Chính sách đổi trả', path: '/chinh-sach-doi-tra' },
      { label: 'Chính sách bảo hành', path: '/chinh-sach-bao-hanh' },
      { label: 'Chính sách vận chuyển', path: '/chinh-sach-van-chuyen' },
      { label: 'Câu hỏi thường gặp', path: '/cau-hoi-thuong-gap' },
    ],
  },
  {
    key: 'store',
    title: 'Thông tin cửa hàng',
    links: [
      { label: 'Về chúng tôi', path: '/ve-chung-toi' },
      { label: 'Hệ thống cửa hàng', path: '/he-thong-cua-hang' },
      { label: 'Tuyển dụng', path: '/tuyen-dung' },
      { label: 'Tin tức', path: '/tin-tuc' },
      { label: 'Liên hệ', path: '/lien-he' },
    ],
  },
  {
    key: 'policy',
    title: 'Chính sách',
    links: [
      { label: 'Chính sách bảo mật', path: '/chinh-sach-bao-mat' },
      { label: 'Điều khoản sử dụng', path: '/dieu-khoan-su-dung' },
      { label: 'Chính sách thanh toán', path: '/chinh-sach-thanh-toan' },
      { label: 'Chính sách giao hàng', path: '/chinh-sach-giao-hang' },
      { label: 'Chính sách hoàn tiền', path: '/chinh-sach-hoan-tien' },
    ],
  },
])

export const FOOTER_PAGES = Object.freeze({
  '/trung-tam-tro-giup': {
    path: '/trung-tam-tro-giup',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Trung tâm trợ giúp',
    description: 'Tổng hợp kênh hỗ trợ trực tiếp và hướng dẫn nhanh về tài khoản, đặt hàng COD, theo dõi đơn và chính sách hậu mãi tại T-clothes.',
    quickActions: [
      { label: 'Mở chat hỗ trợ khách hàng', to: '/account/messages', primary: true },
      { label: 'Xem đơn hàng của tôi', to: '/account/orders' },
    ],
    sections: [
      {
        id: 'kenh-ho-tro-truc-tuyen',
        heading: '1. Kênh hỗ trợ đang hoạt động',
        paragraphs: [
          'Kênh hỗ trợ chính thức hiện đang hoạt động trên hệ thống là Chat Hỗ trợ T-clothes theo thời gian thực. Bạn có thể mở nút Hỗ trợ ở góc dưới trang mua sắm hoặc truy cập mục Tin nhắn trong tài khoản khách hàng.',
          'Khi gửi câu hỏi, bạn có thể chọn chi nhánh Hà Nội, TP. Hồ Chí Minh hoặc để hệ thống tự điều phối đến bộ phận phụ trách phù hợp.',
        ],
        bullets: [
          'Khách đã đăng nhập (CUSTOMER) gửi tin và nhận phản hồi dưới tên chung “Hỗ trợ T-clothes”.',
          'Hỗ trợ thu hồi tin nhắn gửi nhầm trong cuộc hội thoại đang mở và lưu lại toàn bộ lịch sử để bạn tra cứu tại /account/messages.',
          'Khách chưa đăng nhập (Guest) cần đăng nhập tài khoản khách hàng trước khi bắt đầu hội thoại để bảo vệ riêng tư hội thoại.',
        ],
      },
      {
        id: 'tu-tra-cuu-nhanh',
        heading: '2. Tra cứu nhanh theo nhu cầu',
        steps: [
          { title: 'Quản lý tài khoản & đăng nhập', detail: 'Đăng ký, đăng nhập bằng email/tên đăng nhập hoặc Google OAuth tại /dang-nhap; đặt lại mật khẩu qua /quen-mat-khau và cập nhật hồ sơ, sổ địa chỉ trong /account.' },
          { title: 'Giỏ hàng & đặt mua COD', detail: 'Chọn sản phẩm và phân loại (size/màu), thêm vào giỏ, xác nhận địa chỉ nhận hàng và đặt đơn COD tại /account/checkout.' },
          { title: 'Theo dõi trạng thái đơn hàng', detail: 'Xem chi tiết đơn và lịch sử xử lý (Chờ xác nhận → Đã xác nhận → Đang xử lý → Đang giao → Đã giao) tại /account/orders.' },
          { title: 'Hỗ trợ đổi trả, bảo hành hoặc hoàn tiền', detail: 'Nhắn mã đơn hàng (#mã đơn) và mô tả/ảnh vấn đề trực tiếp qua Chat Hỗ trợ T-clothes để chi nhánh xử lý đơn tiếp nhận.' },
        ],
      },
      {
        id: 'phan-biet-chinh-sach',
        heading: '3. Phân biệt nhanh Đổi trả · Bảo hành · Hoàn tiền',
        comparisonRows: [
          { label: 'Chính sách đổi trả', scope: 'Sản phẩm giao nhầm mẫu/size, thiếu số lượng, lỗi sản xuất hoặc cần đổi theo thỏa thuận khi nhận hàng.', action: 'Liên hệ kèm mã đơn trước hoặc ngay khi kiểm/nhận hàng.' },
          { label: 'Chính sách bảo hành', scope: 'Lỗi kỹ thuật gia công/chất liệu phát sinh trong quá trình sử dụng bình thường (bung chỉ, khóa kéo, nút cài...).', action: 'Gửi mô tả tình trạng qua chat hỗ trợ để chi nhánh đánh giá.' },
          { label: 'Chính sách hoàn tiền', scope: 'Hủy đơn trước thu COD (không phát sinh thu) hoặc hoàn lại khoản tiền đã thanh toán cho đơn đủ điều kiện hoàn (REFUNDED).', action: 'Nhân sự chi nhánh xác nhận trạng thái đơn và thỏa thuận hoàn trực tiếp.' },
        ],
      },
    ],
    relatedPaths: ['/huong-dan-mua-hang', '/cau-hoi-thuong-gap', '/lien-he', '/chinh-sach-doi-tra'],
  },

  '/huong-dan-mua-hang': {
    path: '/huong-dan-mua-hang',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Hướng dẫn mua hàng',
    description: 'Quy trình chọn sản phẩm từ danh mục cố định T-clothes, thêm giỏ hàng, lưu địa chỉ và đặt đơn COD.',
    quickActions: [
      { label: 'Quay lại mua sắm', to: '/', primary: true },
      { label: 'Xem địa chỉ giao hàng', to: '/account/addresses' },
    ],
    sections: [
      {
        id: 'tim-va-chon-san-pham',
        heading: '1. Tìm kiếm và chọn đúng phân loại sản phẩm',
        paragraphs: [
          'Cửa hàng phân nhóm theo 4 ngành hàng chính (Thời trang nữ, Thời trang nam, Thời trang trẻ em, Thời trang em bé) cùng 23 nhóm sản phẩm và 105 loại sản phẩm cố định.',
          'Trên thẻ sản phẩm, bấm Xem nhanh hoặc tên sản phẩm để xem mô tả, chọn đúng biến thể (màu sắc, kích cỡ, mã SKU) và kiểm tra giá bán trước khi thêm vào giỏ.',
        ],
      },
      {
        id: 'gio-hang-va-dang-nhap',
        heading: '2. Giỏ hàng Guest và đồng bộ tài khoản khách hàng',
        paragraphs: [
          'Bạn có thể thêm sản phẩm vào giỏ hàng ngay cả khi chưa đăng nhập (giỏ Guest được lưu cục bộ trên trình duyệt).',
          'Để tiến hành đặt hàng, lưu sản phẩm yêu thích hoặc nhắn tin hỗ trợ, hãy đăng nhập tài khoản Khách hàng (hỗ trợ email/mật khẩu hoặc Google). Hệ thống sẽ tự động gộp các SKU hợp lệ trong giỏ Guest vào giỏ hàng tài khoản trên cơ sở dữ liệu.',
        ],
      },
      {
        id: 'cac-buoc-dat-hang-cod',
        heading: '3. Các bước đặt hàng (COD)',
        steps: [
          { title: 'Bước 1: Chuẩn bị địa chỉ giao hàng', detail: 'Vào mục Tài khoản → Địa chỉ giao hàng (/account/addresses) để thêm họ tên người nhận, số điện thoại di động hợp lệ và địa chỉ nhận hàng.' },
          { title: 'Bước 2: Chọn chi nhánh xử lý & kiểm tra mã ưu đãi', detail: 'Tại trang Xác nhận đơn hàng (/account/checkout), chọn chi nhánh xử lý (Hà Nội, TP. Hồ Chí Minh hoặc để hệ thống tự chọn chi nhánh còn tồn kho phù hợp). Nếu có mã khuyến mãi đang hoạt động, nhập mã để máy chủ xác minh và trừ giảm giá.' },
          { title: 'Bước 3: Xác nhận đặt hàng COD', detail: 'Kiểm tra lại danh sách sản phẩm, ghi chú đơn (nếu có) và bấm Đặt hàng · COD. Tồn kho của chi nhánh xử lý sẽ được giữ và trừ nguyên tử ngay khi tạo đơn.' },
          { title: 'Bước 4: Theo dõi đơn và thanh toán khi nhận', detail: 'Theo dõi tiến trình tại /account/orders và thanh toán tiền mặt khi nhận hàng (COD).' },
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-thanh-toan', '/chinh-sach-van-chuyen', '/chinh-sach-giao-hang', '/cau-hoi-thuong-gap'],
  },

  '/chinh-sach-doi-tra': {
    path: '/chinh-sach-doi-tra',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Chính sách đổi trả',
    description: 'Quy định rõ ràng về điều kiện, cách thức tiếp nhận đổi trả sản phẩm thời trang và phân biệt với bảo hành, hoàn tiền.',
    quickActions: [
      { label: 'Nhắn hỗ trợ đổi trả kèm mã đơn', to: '/account/messages', primary: true },
      { label: 'Chính sách hoàn tiền', to: '/chinh-sach-hoan-tien' },
    ],
    sections: [
      {
        id: 'pham-vi-doi-tra',
        heading: '1. Khi nào áp dụng đổi trả (khác với Bảo hành và Hoàn tiền)',
        paragraphs: [
          'Chính sách đổi trả áp dụng ngay ở bước kiểm nhận hàng hoặc đối với sản phẩm chưa qua sử dụng cần đổi sang đúng mẫu, đúng kích cỡ, hoặc xử lý lỗi từ khâu đóng gói/nhà sản xuất. Chính sách này khác với Bảo hành (xử lý lỗi kỹ thuật gia công phát sinh sau khi sử dụng) và Hoàn tiền (hoàn lại tiền hoặc hủy nghĩa vụ thanh toán).',
        ],
        bullets: [
          'Giao sai mẫu mã, sai màu sắc, sai kích cỡ hoặc thiếu sản phẩm so với thông tin đơn hàng trên /account/orders.',
          'Sản phẩm phát hiện lỗi ngoại quan rõ ràng (rách vải, ố bẩn, hỏng khóa kéo, mất phụ kiện đi kèm) trước khi sử dụng.',
          'Trường hợp cửa hàng cung cấp thông tin không chính xác hoặc không đầy đủ theo Điều 37 Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15: khách hàng có quyền đơn phương chấm dứt hợp đồng trong vòng 30 ngày kể từ ngày giao kết theo Khoản 3 Điều 38 của Luật này.',
        ],
        comparisonRows: [
          {
            label: 'Đổi trả',
            scope: 'Sản phẩm chưa qua sử dụng, còn tem nhãn hoặc giao sai mẫu/size/lỗi ngoại quan ban đầu.',
            action: 'Kiểm tra cùng chi nhánh xử lý đơn để đổi đúng SKU hoặc trả hàng trước khi xác nhận nhận hoàn tất.',
          },
          {
            label: 'Bảo hành',
            scope: 'Sản phẩm đã nhận và gặp lỗi kỹ thuật gia công (đường may, khóa kéo, khuy cài) trong sử dụng bình thường.',
            action: 'Gửi ảnh lỗi qua Hỗ trợ T-clothes kèm mã đơn để chi nhánh kiểm tra hướng khắc phục.',
          },
          {
            label: 'Hoàn tiền',
            scope: 'Đơn đã thu COD nhưng sản phẩm lỗi/không thể thay thế hoặc chấm dứt hợp đồng hợp pháp.',
            action: 'Chi nhánh đối soát, cập nhật trạng thái REFUNDED và hoàn tiền theo hình thức thực tế thống nhất.',
          },
        ],
      },
      {
        id: 'dieu-kien-san-pham-doi-tra',
        heading: '2. Điều kiện tình trạng sản phẩm khi đổi trả',
        bullets: [
          'Sản phẩm còn nguyên trạng như lúc nhận, chưa qua giặt tẩy, chưa sửa cắt, không dính mùi hoặc hư hỏng phát sinh từ phía người dùng (trừ trường hợp kiểm tra phát hiện lỗi).',
          'Còn đủ tem nhãn, thẻ bài và phụ kiện đi kèm (nếu có trong đơn gốc).',
          'Có thông tin mã đơn hàng trên tài khoản T-clothes để chi nhánh xử lý đối chiếu tồn kho và phân loại SKU.',
        ],
      },
      {
        id: 'quy-trinh-tiep-nhan',
        heading: '3. Quy trình yêu cầu đổi trả hiện tại',
        steps: [
          { title: 'Bước 1: Chuẩn bị thông tin đơn', detail: 'Mở /account/orders để lấy mã đơn (#8 ký tự đầu), tên sản phẩm, mã SKU và chụp ảnh tình trạng sản phẩm thực tế.' },
          { title: 'Bước 2: Gửi yêu cầu qua Chat Hỗ trợ T-clothes', detail: 'Nhắn tin trong mục Tin nhắn (/account/messages) hoặc widget Hỗ trợ kèm chi nhánh xử lý đơn của bạn (hiện tại hệ thống chưa có nút gửi phiếu đổi trả tự động trong trang Đơn hàng).' },
          { title: 'Bước 3: Xác nhận hướng xử lý với chi nhánh', detail: 'Nhân sự tại chi nhánh xử lý đơn kiểm tra tồn kho biến thể thay thế và xác nhận trực tiếp với khách hàng phương thức đổi hàng hoặc chuyển sang quy trình hoàn tiền nếu hết mẫu thay thế.' },
        ],
      },
      {
        id: 'chi-phi-doi-tra',
        heading: '4. Nguyên tắc chi phí đổi trả & minh bạch thông tin',
        paragraphs: [
          'Nếu lỗi phát sinh từ cửa hàng (giao nhầm, thiếu hàng, lỗi sản phẩm) hoặc chấm dứt hợp đồng hợp pháp do thiếu thông tin theo Điều 38 Luật 19/2023/QH15, khách hàng không phải chịu chi phí chấm dứt đối với phần hàng hóa chưa sử dụng.',
          'Với nhu cầu đổi size/mẫu từ phía khách hàng hoặc trường hợp chưa cấu hình bảng phí vận chuyển cố định trên hệ thống, chi nhánh xử lý sẽ trao đổi và xác nhận rõ mọi chi phí phát sinh (nếu có) trước khi thực hiện đổi.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-bao-hanh', '/chinh-sach-hoan-tien', '/chinh-sach-giao-hang', '/trung-tam-tro-giup'],
  },

  '/chinh-sach-bao-hanh': {
    path: '/chinh-sach-bao-hanh',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Chính sách bảo hành',
    description: 'Phân biệt chính sách bảo hành kỹ thuật sản phẩm thời trang sau sử dụng với chính sách đổi trả và hoàn tiền.',
    quickActions: [
      { label: 'Gửi yêu cầu kiểm tra bảo hành', to: '/account/messages', primary: true },
      { label: 'Xem chính sách đổi trả', to: '/chinh-sach-doi-tra' },
    ],
    sections: [
      {
        id: 'phan-biet-bao-hanh',
        heading: '1. Phạm vi bảo hành (khác với Đổi trả)',
        paragraphs: [
          'Chính sách bảo hành áp dụng đối với sản phẩm thời trang đã qua sử dụng trong điều kiện bảo quản bình thường nhưng xuất hiện lỗi kỹ thuật từ quá trình gia công hoặc phụ kiện hoàn thiện.',
          'Website hiện chưa phát hành thẻ bảo hành điện tử hay ấn định một số tháng bảo hành cố định cho mọi mặt hàng; nếu sản phẩm có thông tin bảo hành riêng từ nhà sản xuất trên nhãn mác hoặc phần mô tả sản phẩm, T-clothes áp dụng đúng theo thông tin đi kèm sản phẩm đó.',
        ],
      },
      {
        id: 'truong-hop-duoc-ho-tro',
        heading: '2. Các trường hợp tiếp nhận kiểm tra bảo hành',
        bullets: [
          'Lỗi đường may bị bung chỉ tại vị trí không chịu tác động xé rách cơ học.',
          'Lỗi phụ kiện gắn sẵn như khuy cài, nút bấm hoặc khóa kéo phát sinh do lỗi lắp ráp.',
          'Khác với đổi trả: sản phẩm đổi mới toàn bộ chỉ áp dụng theo Chính sách đổi trả khi còn nguyên trạng; với hàng đã sử dụng, chi nhánh ưu tiên phương án sửa chữa/khắc phục kỹ thuật hoặc thỏa thuận hỗ trợ cụ thể.',
        ],
      },
      {
        id: 'ngoai-tru-bao-hanh',
        heading: '3. Trường hợp không thuộc phạm vi bảo hành',
        bullets: [
          'Hao mòn tự nhiên trong quá trình mặc, xù lông do ma sát hoặc phai màu do giặt tẩy, phơi nắng sai hướng dẫn trên nhãn.',
          'Rách vải, cháy, biến dạng phom dáng hoặc ố màu do tác động ngoại lực, hóa chất mạnh hoặc tự ý chỉnh sửa kích thước bên ngoài.',
          'Không xác minh được lịch sử giao dịch mua hàng tại T-clothes.',
        ],
      },
      {
        id: 'cach-tiep-nhan-bao-hanh',
        heading: '4. Cách gửi yêu cầu kiểm tra bảo hành',
        paragraphs: [
          'Khách hàng đăng nhập tài khoản đã đặt đơn, mở Chat Hỗ trợ T-clothes (/account/messages) và cung cấp mã đơn hàng tại /account/orders cùng ảnh chụp rõ vị trí lỗi để chi nhánh phụ trách tiếp nhận và phản hồi hướng xử lý phù hợp.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-doi-tra', '/chinh-sach-hoan-tien', '/trung-tam-tro-giup'],
  },

  '/chinh-sach-van-chuyen': {
    path: '/chinh-sach-van-chuyen',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Chính sách vận chuyển',
    description: 'Thông tin chính xác về chi nhánh xuất hàng, phí vận chuyển hiện tại trong hệ thống và giới hạn tích hợp vận đơn.',
    quickActions: [
      { label: 'Xem hệ thống chi nhánh', to: '/he-thong-cua-hang', primary: true },
      { label: 'Chính sách giao hàng', to: '/chinh-sach-giao-hang' },
    ],
    sections: [
      {
        id: 'chi-nhanh-dieu-phoi',
        heading: '1. Điều phối chi nhánh xuất hàng',
        paragraphs: [
          'T-clothes vận hành hệ thống tồn kho tách riêng theo từng chi nhánh hoạt động (hiện gồm chi nhánh Hà Nội và chi nhánh TP. Hồ Chí Minh).',
          'Khi đặt hàng tại /account/checkout, bạn có thể chọn chi nhánh mong muốn hoặc để hệ thống tự chọn từ chi nhánh mặc định cho đơn online (Hà Nội) hay chi nhánh còn đủ tồn kho toàn bộ sản phẩm trong giỏ hàng.',
        ],
      },
      {
        id: 'phi-van-chuyen-hien-tai',
        heading: '2. Phí vận chuyển trong hệ thống hiện tại',
        paragraphs: [
          'Trên phiên bản hiện tại của website, trường phí vận chuyển (shipping_fee) khi tạo đơn hàng qua hàm checkout_cart được ghi nhận là 0 đ. Hệ thống chưa kết nối API tính cước theo khoảng cách hay đơn vị vận chuyển tự động bên thứ ba.',
          'Trường hợp đơn hàng có phát sinh phụ phí giao nhận đặc biệt ngoài hệ thống, nhân sự chi nhánh sẽ thông báo và chỉ xác nhận giao khi có sự đồng ý rõ ràng của khách hàng trước khi chuyển trạng thái Đang giao (SHIPPED).',
        ],
      },
      {
        id: 'thoi-gian-xu-ly-van-chuyen',
        heading: '3. Thời gian chuẩn bị và bàn giao vận chuyển',
        paragraphs: [
          'Hệ thống hiện chưa cam kết số giờ hoặc số ngày giao cố định theo từng tỉnh/thành trên giao diện tự động vì chưa tích hợp theo dõi hành trình trực tiếp từ hãng vận chuyển.',
          'Ngay khi nhân sự chi nhánh chuyển đơn từ Chờ xác nhận sang Đã xác nhận, Đang xử lý và Đang giao, trạng thái đơn sẽ cập nhật trực tiếp trong mục Đơn hàng của tôi (/account/orders). Bạn luôn có thể nhắn hỏi tiến độ trực tiếp qua Chat Hỗ trợ T-clothes.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-giao-hang', '/huong-dan-mua-hang', '/chinh-sach-thanh-toan', '/he-thong-cua-hang'],
  },

  '/cau-hoi-thuong-gap': {
    path: '/cau-hoi-thuong-gap',
    groupTitle: 'Hỗ trợ khách hàng',
    title: 'Câu hỏi thường gặp',
    description: 'Giải đáp các thắc mắc phổ biến về tài khoản, đăng nhập Google, giỏ hàng, thanh toán COD, chi nhánh và chat hỗ trợ.',
    quickActions: [
      { label: 'Chưa thấy câu trả lời? Chat ngay', to: '/account/messages', primary: true },
      { label: 'Trung tâm trợ giúp', to: '/trung-tam-tro-giup' },
    ],
    sections: [
      {
        id: 'faq-tai-khoan-dang-nhap',
        heading: '1. Tài khoản và đăng nhập',
        faqs: [
          {
            q: 'Tôi có cần tạo tài khoản mới xem được sản phẩm và giỏ hàng không?',
            a: 'Không. Khách truy cập (Guest) có thể xem đầy đủ 105 loại sản phẩm, tìm kiếm và thêm vào giỏ Guest lưu trên trình duyệt. Tuy nhiên bạn cần đăng nhập tài khoản Khách hàng (CUSTOMER) để đặt hàng COD, lưu địa chỉ giao hàng, lưu yêu thích, viết đánh giá sau khi giao và nhắn tin hỗ trợ realtime.',
          },
          {
            q: 'Tôi có thể đăng nhập bằng Google không?',
            a: 'Có, khi cấu hình Google OAuth đã bật trên Supabase của dự án. Tài khoản tạo mới từ đăng ký công khai hoặc Google OAuth luôn tự động nhận đúng vai trò Khách hàng (CUSTOMER).',
          },
          {
            q: 'Làm sao khi tôi quên mật khẩu?',
            a: 'Truy cập trang /quen-mat-khau (hoặc chọn Quên mật khẩu? tại màn hình /dang-nhap), nhập đúng email đã đăng ký để nhận liên kết đặt lại mật khẩu tại /reset-password.',
          },
        ],
      },
      {
        id: 'faq-dat-hang-thanh-toan',
        heading: '2. Đặt hàng, khuyến mãi và thanh toán',
        faqs: [
          {
            q: 'T-clothes hiện hỗ trợ những phương thức thanh toán nào cho đơn online?',
            a: 'Hiện tại website chỉ tích hợp Thanh toán khi nhận hàng (COD). Thẻ Visa/Mastercard, ví MoMo và chuyển khoản trực tuyến tự động chưa được tích hợp trên giao diện thanh toán.',
          },
          {
            q: 'Nếu chọn chi nhánh mà sản phẩm không đủ tồn kho ở chi nhánh đó thì sao?',
            a: 'Khi đặt đơn, cơ sở dữ liệu kiểm tra tồn kho thực tế của chi nhánh được chọn (bảng branch_inventory_stock). Nếu chi nhánh đó không đủ hàng, bạn có thể đổi sang chi nhánh còn tồn kho hoặc để hệ thống tự chọn chi nhánh đủ hàng trong bước /account/checkout.',
          },
          {
            q: 'Tôi có thể dùng mã khuyến mãi như thế nào?',
            a: 'Nhập mã giảm giá tại ô Mã khuyến mãi trên trang /account/checkout. Máy chủ sẽ xác minh điều kiện giá trị đơn tối thiểu, hiệu lực thời gian và lượt sử dụng hợp lệ ngay khi tạo đơn.',
          },
        ],
      },
      {
        id: 'faq-chat-va-hau-mai',
        heading: '3. Chat hỗ trợ và sau khi nhận hàng',
        faqs: [
          {
            q: 'Tôi có thể thu hồi tin nhắn đã gửi nhầm trong chat không?',
            a: 'Có. Với hội thoại đang mở (OPEN), bạn có thể bấm Thu hồi ở tin nhắn do mình gửi. Tin nhắn sẽ chuyển thành “Tin nhắn đã thu hồi” theo thời gian thực trên cả phía khách hàng và cửa hàng.',
          },
          {
            q: 'Khi nào tôi có thể gửi đánh giá sản phẩm?',
            a: 'Chức năng gửi đánh giá trong /account/orders được mở cho từng sản phẩm sau khi đơn hàng của bạn đạt trạng thái Đã giao (DELIVERED).',
          },
        ],
      },
    ],
    relatedPaths: ['/huong-dan-mua-hang', '/chinh-sach-doi-tra', '/chinh-sach-bao-hanh', '/chinh-sach-hoan-tien'],
  },

  '/ve-chung-toi': {
    path: '/ve-chung-toi',
    groupTitle: 'Thông tin cửa hàng',
    title: 'Về chúng tôi',
    description: 'Giới thiệu thương hiệu thời trang T-clothes, danh mục 105 loại sản phẩm cho cả gia đình và mô hình vận hành đa chi nhánh.',
    quickActions: [
      { label: 'Khám phá sản phẩm', to: '/', primary: true },
      { label: 'Xem hệ thống chi nhánh', to: '/he-thong-cua-hang' },
    ],
    sections: [
      {
        id: 'gioi-thieu-thuong-hieu',
        heading: '1. Thương hiệu thời trang T-clothes',
        paragraphs: [
          'T-clothes là website thương mại điện tử thời trang hướng tới sự gọn gàng, dễ phối và thiết thực cho mọi thành viên trong gia đình: Thời trang nữ, Thời trang nam, Thời trang trẻ em và Thời trang em bé.',
          'Hệ thống danh mục được chuẩn hóa cố định theo cấu trúc 4 nhóm gốc, 23 nhóm sản phẩm và 105 loại sản phẩm để khách hàng lọc, tìm kiếm và chọn đúng mặt hàng nhanh chóng trên cả máy tính lẫn điện thoại.',
        ],
      },
      {
        id: 'van-hanh-minh-bach',
        heading: '2. Vận hành đa chi nhánh & bảo mật dữ liệu',
        bullets: [
          'Quản lý tồn kho tách bạch theo từng chi nhánh (hiện có Hà Nội và TP. Hồ Chí Minh) giúp kiểm tra tồn kho và xử lý đơn chính xác ở phía cơ sở dữ liệu.',
          'Hệ thống phân quyền rõ ràng giữa Khách hàng, Nhân viên bán hàng, Quản lý chi nhánh và Chủ cửa hàng thông qua Supabase Auth & Row Level Security (RLS).',
          'Kênh Chat Hỗ trợ T-clothes kết nối trực tiếp theo thời gian thực, bảo vệ riêng tư thông tin nội bộ và lịch sử trao đổi của khách hàng.',
        ],
      },
    ],
    relatedPaths: ['/he-thong-cua-hang', '/lien-he', '/chinh-sach-bao-mat'],
  },

  '/he-thong-cua-hang': {
    path: '/he-thong-cua-hang',
    groupTitle: 'Thông tin cửa hàng',
    title: 'Hệ thống cửa hàng',
    description: 'Danh sách chi nhánh thực tế được lấy trực tiếp từ cơ sở dữ liệu T-clothes; không hiển thị địa chỉ hoặc số điện thoại giả định.',
    dynamicType: 'branches',
    quickActions: [
      { label: 'Nhắn hỏi chi nhánh qua chat', to: '/account/messages', primary: true },
      { label: 'Xem trang Liên hệ', to: '/lien-he' },
    ],
    sections: [
      {
        id: 'luu-y-thong-tin-chi-nhanh',
        heading: 'Thông tin hiển thị từ dữ liệu thực của hệ thống',
        paragraphs: [
          'Dữ liệu chi nhánh phía trên được đọc trực tiếp từ bảng branches và store_settings trong Supabase. Nếu Chủ cửa hàng chưa điền số nhà chi tiết hoặc số điện thoại riêng của chi nhánh trong khu quản trị (/management/branches hoặc /management/settings), hệ thống giữ nguyên trạng thái chưa công bố và khuyến nghị bạn liên hệ qua Chat Hỗ trợ T-clothes.',
        ],
      },
    ],
    relatedPaths: ['/lien-he', '/chinh-sach-van-chuyen', '/ve-chung-toi'],
  },

  '/tuyen-dung': {
    path: '/tuyen-dung',
    groupTitle: 'Thông tin cửa hàng',
    title: 'Tuyển dụng',
    description: 'Thông tin minh bạch về trạng thái tuyển dụng của T-clothes; không đăng tin hoặc vị trí tuyển dụng giả.',
    quickActions: [
      { label: 'Đi tới trang Liên hệ', to: '/lien-he', primary: true },
      { label: 'Về trang chủ', to: '/' },
    ],
    sections: [
      {
        id: 'trang-thai-tuyen-dung',
        heading: '1. Thông báo tuyển dụng hiện tại',
        paragraphs: [
          'Hiện tại T-clothes chưa có vị trí tuyển dụng chính thức nào được đăng tuyển công khai trên website.',
          'Website chỉ công bố vị trí tuyển dụng khi có nhu cầu nhân sự thật sự được Chủ cửa hàng phê duyệt và mở nhận hồ sơ; chúng tôi không đăng tin mẫu hay vị trí không có thật.',
        ],
      },
      {
        id: 'lien-he-khi-co-nhu-cau',
        heading: '2. Trao đổi thông tin nhân sự chi nhánh',
        paragraphs: [
          'Nếu bạn muốn hỏi trước về lịch mở tuyển tại chi nhánh Hà Nội hoặc TP. Hồ Chí Minh, vui lòng theo dõi thông báo từ cửa hàng tại mục Tin tức hoặc nhắn trực tiếp qua kênh Hỗ trợ T-clothes sau khi đăng nhập.',
          'Lưu ý bảo mật: Tài khoản nhân sự nội bộ (SALES_STAFF, BRANCH_MANAGER) chỉ được Chủ cửa hàng hoặc Quản lý chi nhánh có thẩm quyền khởi tạo qua hệ thống nội bộ; trang đăng ký công khai không cấp quyền nhân sự.',
        ],
      },
    ],
    relatedPaths: ['/lien-he', '/tin-tuc', '/he-thong-cua-hang'],
  },

  '/tin-tuc': {
    path: '/tin-tuc',
    groupTitle: 'Thông tin cửa hàng',
    title: 'Tin tức',
    description: 'Hiển thị thông báo công khai và banner thực tế từ cửa hàng T-clothes; không tạo bài viết tin tức giả.',
    dynamicType: 'news',
    quickActions: [
      { label: 'Xem sản phẩm mới nhất', to: '/', primary: true },
      { label: 'Trung tâm trợ giúp', to: '/trung-tam-tro-giup' },
    ],
    sections: [
      {
        id: 'nguon-tin-tuc-chinh-thuc',
        heading: 'Nguyên tắc công bố thông tin',
        paragraphs: [
          'Trang Tin tức đồng bộ trực tiếp thông báo công khai (announcement) và banner đang bật từ khu vực quản trị T-clothes. Khi cửa hàng chưa đăng bản tin mới, trang sẽ giữ trạng thái trống trung thực thay vì chèn bài viết mẫu hoặc mốc thời gian không có thật.',
        ],
      },
    ],
    relatedPaths: ['/ve-chung-toi', '/huong-dan-mua-hang', '/tuyen-dung'],
  },

  '/lien-he': {
    path: '/lien-he',
    groupTitle: 'Thông tin cửa hàng',
    title: 'Liên hệ',
    description: 'Kênh liên hệ trực tiếp được xác minh từ cài đặt cửa hàng và hệ thống chat hỗ trợ trực tuyến T-clothes.',
    dynamicType: 'contact',
    quickActions: [
      { label: 'Chat với Hỗ trợ T-clothes', to: '/account/messages', primary: true },
      { label: 'Xem hệ thống chi nhánh', to: '/he-thong-cua-hang' },
    ],
    sections: [
      {
        id: 'huong-dan-gui-yeu-cau',
        heading: 'Cách nhận phản hồi nhanh nhất từ cửa hàng',
        bullets: [
          'Với câu hỏi về sản phẩm, size, tồn kho hoặc đơn hàng đang giao: sử dụng Chat Hỗ trợ T-clothes (nút Hỗ trợ góc dưới màn hình hoặc /account/messages) và chọn đúng chi nhánh (Hà Nội / TP. Hồ Chí Minh) để nhân viên phụ trách tiếp nhận ngay.',
          'Với thông tin email, số điện thoại hoặc địa chỉ văn phòng: chỉ hiển thị khi Chủ cửa hàng đã điền thông tin xác thực tại /management/settings. Website không sử dụng số hotline hoặc email giả định.',
        ],
      },
    ],
    relatedPaths: ['/he-thong-cua-hang', '/trung-tam-tro-giup', '/chinh-sach-bao-mat'],
  },

  '/chinh-sach-bao-mat': {
    path: '/chinh-sach-bao-mat',
    groupTitle: 'Chính sách',
    title: 'Chính sách bảo mật',
    description: 'Mô tả trung thực dữ liệu cá nhân thu thập, dịch vụ hạ tầng Supabase/Google OAuth/Vercel và quyền chủ thể dữ liệu theo pháp luật Việt Nam.',
    quickActions: [
      { label: 'Quản lý hồ sơ cá nhân', to: '/account/profile', primary: true },
      { label: 'Điều khoản sử dụng', to: '/dieu-khoan-su-dung' },
    ],
    sections: [
      {
        id: 'can-cu-phap-ly-bao-mat',
        heading: '1. Căn cứ pháp lý áp dụng tại Việt Nam',
        paragraphs: [
          'Chính sách bảo mật dữ liệu cá nhân của T-clothes được xây dựng bám sát các yêu cầu hiện hành tại Việt Nam, gồm:',
        ],
        bullets: [
          'Nghị định số 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân (hiệu lực từ 01/07/2023) và Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (có hiệu lực từ 01/01/2026) về sự đồng ý của chủ thể dữ liệu, minh bạch mục đích xử lý và bảo đảm quyền kiểm soát dữ liệu.',
          'Nghị định số 52/2013/NĐ-CP và Nghị định số 85/2021/NĐ-CP về thương mại điện tử đối với nghĩa vụ công khai chính sách bảo vệ thông tin cá nhân người tiêu dùng.',
          'Luật Bảo vệ quyền lợi người tiêu dùng số 19/2023/QH15 (hiệu lực từ 01/07/2024) về minh bạch thông tin giao dịch điện tử.',
        ],
      },
      {
        id: 'du-lieu-thu-thap-thuc-te',
        heading: '2. Dữ liệu hệ thống thực sự thu thập và lưu trữ',
        bullets: [
          'Thông tin tài khoản (profiles & auth.users): địa chỉ email, họ tên, tên đăng nhập (tùy chọn), số điện thoại (nếu cung cấp), mật khẩu (được mã hóa/xử lý trực tiếp bởi Supabase Auth, website không lưu mật khẩu thô ở bảng profile).',
          'Thông tin giao nhận & mua sắm: sổ địa chỉ (tên người nhận, số điện thoại, địa chỉ chi tiết tại customer_addresses), giỏ hàng (carts trên database hoặc giỏ Guest trên localStorage trình duyệt), đơn hàng (orders, order_items), danh sách yêu thích (favorites) và đánh giá sản phẩm (reviews).',
          'Dữ liệu chat hỗ trợ (conversations, messages): nội dung tin nhắn khách hàng gửi tới Hỗ trợ T-clothes. Danh tính, vai trò nhân viên và ghi chú nội bộ không bị lộ ra giao diện khách hàng. Tin nhắn thu hồi được đánh dấu “Tin nhắn đã thu hồi” ở hiển thị chung và lưu dấu vết kiểm tra nội bộ tại chat_message_recalls / audit_logs.',
          'Phiên trình duyệt cô lập theo từng thẻ (tab): token phiên Supabase Auth được lưu riêng trong sessionStorage của từng thẻ trình duyệt với storageKey độc lập theo tab (không lưu token đăng nhập vào localStorage dùng chung). Khi đóng thẻ hoặc bấm Đăng xuất (scope cục bộ của thẻ), chỉ token và ngữ cảnh quyền của thẻ hiện tại bị xóa.',
        ],
      },
      {
        id: 'dich-vu-ha-tang-ben-thu-ba',
        heading: '3. Hạ tầng kỹ thuật và bên xử lý dữ liệu liên quan',
        bullets: [
          'Supabase (Authentication, PostgreSQL, Storage, Realtime, Edge Functions): lưu trữ dữ liệu, xác thực phiên và kiểm soát truy cập theo từng tài khoản/chi nhánh bằng Row Level Security (RLS) và hàm SECURITY DEFINER.',
          'Google OAuth (nếu bạn chủ động chọn “Tiếp tục với Google”): nhận email và tên hiển thị cơ bản từ Google để xác thực phiên Customer.',
          'Vercel: triển khai và phân phối giao diện web tĩnh React/Vite tới trình duyệt.',
          'Dịch vụ xử lý ảnh (backend/ Image API): chỉ phục vụ quản trị viên xử lý ảnh sản phẩm trước khi lưu vào kho ảnh công khai product-images; không thu thập hoặc xử lý ảnh cá nhân của khách mua sắm.',
        ],
      },
      {
        id: 'quyen-cua-khach-hang',
        heading: '4. Quyền của bạn đối với dữ liệu cá nhân',
        paragraphs: [
          'Theo Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, bạn có quyền được biết mục đích xử lý, rút lại sự đồng ý, tự truy cập/chỉnh sửa họ tên và số điện thoại tại /account/profile, chỉnh sửa/xóa địa chỉ tại /account/addresses, thu hồi tin nhắn đã gửi và liên hệ qua kênh Hỗ trợ T-clothes nếu cần yêu cầu hỗ trợ liên quan tới dữ liệu tài khoản của mình.',
        ],
      },
    ],
    relatedPaths: ['/dieu-khoan-su-dung', '/chinh-sach-thanh-toan', '/lien-he'],
  },

  '/dieu-khoan-su-dung': {
    path: '/dieu-khoan-su-dung',
    groupTitle: 'Chính sách',
    title: 'Điều khoản sử dụng',
    description: 'Quy tắc sử dụng website T-clothes, tài khoản xác thực, đặt hàng COD và cơ chế giải quyết phản ánh đúng thực tế hệ thống.',
    quickActions: [
      { label: 'Chính sách bảo mật', to: '/chinh-sach-bao-mat', primary: true },
      { label: 'Liên hệ hỗ trợ', to: '/lien-he' },
    ],
    sections: [
      {
        id: 'pham-vi-va-tai-khoan',
        heading: '1. Tài khoản và tính trung thực khi sử dụng',
        bullets: [
          'Người dùng tạo tài khoản công khai bằng email hoặc Google OAuth được cấp vai trò Khách hàng (CUSTOMER) để mua sắm, theo dõi đơn và chat hỗ trợ. Không cho phép sử dụng công cụ tự động tạo tài khoản hàng loạt, phá hoại hay giả mạo quyền quản trị.',
          'Mọi quyền truy cập trang quản lý, chi nhánh, tồn kho, phê duyệt đều do máy chủ Supabase xác minh theo JWT và cơ sở dữ liệu.',
        ],
      },
      {
        id: 'giao-ket-don-hang-va-gia',
        heading: '2. Giao kết đặt hàng và giá bán',
        paragraphs: [
          'Theo Điều 37 và Điều 38 Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15 cùng Nghị định 52/2013/NĐ-CP, giá sản phẩm, phân loại SKU và tổng giá trị thanh toán COD được hiển thị rõ ràng trước khi bạn bấm xác nhận đặt đơn tại /account/checkout.',
          'Đơn hàng chỉ hợp lệ khi biến thể sản phẩm còn trạng thái đang bán (PUBLISHED / active) và chi nhánh xử lý còn đủ số lượng tồn kho tại thời điểm giao dịch được xác nhận trên cơ sở dữ liệu.',
        ],
      },
      {
        id: 'chinh-sach-lien-quan-va-khieu-nai',
        heading: '3. Quyền sở hữu nội dung & tiếp nhận phản ánh',
        bullets: [
          'Nhãn hiệu T-clothes, giao diện và hình ảnh do cửa hàng đăng tải thuộc quyền quản lý của đơn vị vận hành website.',
          'Mọi phản ánh, khiếu nại liên quan đến chất lượng sản phẩm, giao hàng, đổi trả hoặc dữ liệu cá nhân được tiếp nhận thông qua Chat Hỗ trợ T-clothes hoặc thông tin liên hệ công khai trên trang Liên hệ để đối soát theo mã đơn hàng thực tế.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-bao-mat', '/chinh-sach-doi-tra', '/chinh-sach-hoan-tien'],
  },

  '/chinh-sach-thanh-toan': {
    path: '/chinh-sach-thanh-toan',
    groupTitle: 'Chính sách',
    title: 'Chính sách thanh toán',
    description: 'Thông tin minh bạch về phương thức thanh toán COD đang hoạt động cho đơn online và thanh toán tại quầy (POS).',
    quickActions: [
      { label: 'Hướng dẫn mua hàng COD', to: '/huong-dan-mua-hang', primary: true },
      { label: 'Chính sách hoàn tiền', to: '/chinh-sach-hoan-tien' },
    ],
    sections: [
      {
        id: 'phuong-thuc-online-cod',
        heading: '1. Thanh toán khi nhận hàng (COD) — Phương thức online duy nhất hiện tại',
        paragraphs: [
          'Đối với mọi đơn hàng đặt trực tuyến tại /account/checkout, T-clothes hiện chỉ hỗ trợ một phương thức duy nhất là Thanh toán tiền mặt khi nhận hàng (COD — Cash on Delivery).',
          'Đơn hàng mới tạo qua hàm checkout_cart có trạng thái payment_method = COD và payment_status = UNPAID. Khi đơn giao thành công (DELIVERED), Quản lý chi nhánh hoặc Chủ cửa hàng ghi nhận đã thu COD (PAID) vào hệ thống đối soát.',
        ],
      },
      {
        id: 'cac-phuong-thuc-chua-tich-hop',
        heading: '2. Các phương thức trực tuyến chưa tích hợp',
        bullets: [
          'Thẻ quốc tế (Visa / Mastercard / JCB) và thẻ nội địa ATM qua cổng thanh toán: CHƯA TÍCH HỢP.',
          'Ví điện tử (MoMo, ZaloPay, VNPay) và chuyển khoản tự động tạo QR trên website: CHƯA TÍCH HỢP.',
          'Khách hàng không thực hiện chuyển khoản tới bất kỳ tài khoản cá nhân nào không được xác thực qua kênh chính thức của cửa hàng.',
        ],
      },
      {
        id: 'thanh-toan-tai-quay',
        heading: '3. Ghi nhận thanh toán tại quầy chi nhánh (POS nội bộ)',
        paragraphs: [
          'Khi mua trực tiếp tại chi nhánh (nếu giao dịch qua nhân viên tại quầy), nhân viên tạo phiếu ghi nhận thanh toán tại quầy và phiếu đó phải được Quản lý chi nhánh hoặc Chủ cửa hàng phê duyệt trên hệ thống trước khi hoàn tất ghi nhận thanh toán và trừ tồn kho chi nhánh.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-hoan-tien', '/chinh-sach-giao-hang', '/huong-dan-mua-hang'],
  },

  '/chinh-sach-giao-hang': {
    path: '/chinh-sach-giao-hang',
    groupTitle: 'Chính sách',
    title: 'Chính sách giao hàng',
    description: 'Quy trình xử lý, trạng thái đơn hàng, kiểm hàng khi nhận COD và xử lý giao hàng không thành công.',
    quickActions: [
      { label: 'Kiểm tra đơn hàng của tôi', to: '/account/orders', primary: true },
      { label: 'Chính sách vận chuyển', to: '/chinh-sach-van-chuyen' },
    ],
    sections: [
      {
        id: 'trang-thai-giao-nhan',
        heading: '1. Các bước xử lý và giao đơn hàng',
        steps: [
          { title: 'Chờ xác nhận (PENDING)', detail: 'Đơn COD vừa tạo thành công, tồn kho chi nhánh đã được giữ.' },
          { title: 'Đã xác nhận & Đang xử lý (CONFIRMED → PROCESSING)', detail: 'Chi nhánh phụ trách kiểm tra thông tin người nhận, địa chỉ và đóng gói sản phẩm.' },
          { title: 'Đang giao (SHIPPED)', detail: 'Đơn hàng được xuất giao tới địa chỉ đã lưu trên đơn.' },
          { title: 'Đã giao (DELIVERED)', detail: 'Khách nhận hàng, thanh toán COD; hệ thống mở quyền đánh giá sản phẩm cho đơn này.' },
        ],
      },
      {
        id: 'chinh-sach-kiem-hang',
        heading: '2. Chính sách kiểm hàng (theo Nghị định 85/2021/NĐ-CP)',
        paragraphs: [
          'Trước khi thanh toán COD cho người giao hàng, bạn có quyền đối chiếu thông tin kiện hàng, kiểm tra đúng tên sản phẩm, số lượng, màu sắc, kích cỡ và ngoại quan bên ngoài.',
          'Nếu phát hiện giao sai mẫu, sai size, thiếu sản phẩm hoặc hư hỏng rách bẩn rõ ràng trong lúc kiểm hàng, bạn có quyền từ chối nhận kiện hàng đó (không phải trả tiền COD) và nhắn ngay mã đơn vào Chat Hỗ trợ T-clothes để chi nhánh xử lý.',
        ],
      },
      {
        id: 'giao-khong-thanh-cong-va-huy',
        heading: '3. Hủy đơn và hoàn tồn kho khi không giao được',
        paragraphs: [
          'Nếu đơn hàng bị hủy ở các trạng thái trước Đã giao (CANCELLED) hoặc không liên hệ giao nhận được sau các lần phối hợp, tồn kho của chi nhánh phụ trách sẽ được hệ thống hoàn trả lại tự động và đơn không phát sinh thu tiền COD.',
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-van-chuyen', '/chinh-sach-doi-tra', '/chinh-sach-thanh-toan', '/chinh-sach-hoan-tien'],
  },

  '/chinh-sach-hoan-tien': {
    path: '/chinh-sach-hoan-tien',
    groupTitle: 'Chính sách',
    title: 'Chính sách hoàn tiền',
    description: 'Quy trình hoàn tiền minh bạch gắn với phương thức thanh toán COD hiện có, trạng thái REFUNDED và căn cứ Luật 19/2023/QH15.',
    quickActions: [
      { label: 'Yêu cầu hỗ trợ hoàn tiền', to: '/account/messages', primary: true },
      { label: 'Chính sách đổi trả', to: '/chinh-sach-doi-tra' },
    ],
    sections: [
      {
        id: 'truong-hop-hoan-tien',
        heading: '1. Phân biệt hoàn tiền với hủy đơn chưa thu COD & đổi trả',
        bullets: [
          'Đơn hàng hủy trước lúc giao (CANCELLED): vì đơn online chỉ dùng COD (chưa thu tiền trước qua ví điện tử hay thẻ), bạn không mất khoản thanh toán nào nên không phát sinh giao dịch hoàn tiền.',
          'Đơn hàng đã thu tiền COD (trạng thái Đã giao / PAID) hoặc thanh toán ghi nhận trực tiếp nhưng phát sinh lỗi sản phẩm, giao sai không thể đổi sản phẩm thay thế hoặc thuộc diện hoàn trả hợp lệ: chi nhánh phụ trách xác minh, cập nhật trạng thái Đã hoàn tiền (REFUNDED) và thực hiện hoàn tiền cho khách hàng.',
        ],
      },
      {
        id: 'phuong-thuc-va-thoi-han-hoan',
        heading: '2. Cách thức và thời hạn hoàn tiền',
        paragraphs: [
          'Do website chưa kết nối cổng thanh toán trực tuyến tự động, T-clothes không có tính năng tự động hoàn tiền qua ví MoMo hay hoàn tự động về thẻ Visa/Mastercard.',
          'Khi đơn đủ điều kiện hoàn tiền, nhân sự chi nhánh xử lý sẽ trao đổi trực tiếp qua kênh Hỗ trợ T-clothes hoặc thông tin liên hệ trên đơn để xác nhận hình thức hoàn tiền thực tế (nhận tiền mặt tại chi nhánh hoặc thỏa thuận chuyển trả trực tiếp có xác nhận).',
          'Đối với trường hợp người tiêu dùng đơn phương chấm dứt hợp đồng hợp pháp do bên bán cung cấp thông tin không chính xác/không đầy đủ theo Khoản 3 & Khoản 4 Điều 38 Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15, thời hạn hoàn trả số tiền đã thanh toán tương ứng phần chưa sử dụng không quá 30 ngày kể từ ngày người tiêu dùng thông báo chấm dứt.',
        ],
      },
      {
        id: 'cac-buoc-yeu-cau-hoan-tien',
        heading: '3. Các bước gửi yêu cầu kiểm tra hoàn tiền',
        steps: [
          { title: 'Bước 1: Chuẩn bị mã đơn & chứng từ', detail: 'Lấy mã đơn tại /account/orders kèm ảnh tình trạng sản phẩm (nếu đã nhận hàng).' },
          { title: 'Bước 2: Nhắn qua Hỗ trợ T-clothes', detail: 'Gửi yêu cầu tại /account/messages hoặc widget Hỗ trợ để nhân sự chi nhánh xử lý đơn tiếp nhận.' },
          { title: 'Bước 3: Đối soát & xác nhận hoàn tiền', detail: 'Chi nhánh kiểm tra hàng hoàn/tình trạng đơn, cập nhật trạng thái REFUNDED và xác nhận hoàn tiền với khách hàng.' },
        ],
      },
    ],
    relatedPaths: ['/chinh-sach-doi-tra', '/chinh-sach-thanh-toan', '/chinh-sach-bao-hanh', '/chinh-sach-giao-hang'],
  },
})

/**
 * Look up footer page metadata by pathname; strips trailing slashes for direct route reliability.
 */
export function getFooterPageByPath(pathname) {
  const clean = String(pathname || '').replace(/\/+$/, '') || '/'
  return FOOTER_PAGES[clean] || null
}

/**
 * Return every declared footer route entry for routing, page titles, and validation tests.
 */
export function getAllFooterPages() {
  return Object.values(FOOTER_PAGES)
}
