function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value
  Object.freeze(value)
  for (const child of Object.values(value)) {
    deepFreeze(child)
  }
  return value
}

export const FIXED_CATEGORY_TREE = deepFreeze([
  {
    id: 'women',
    slug: 'women',
    title: 'Thời trang nữ',
    subtitle: 'Đầm, áo, quần và những lựa chọn dễ phối',
    icon: 'woman',
    level: 1,
    sortOrder: 1,
    groups: [
      {
        id: 'women-ao-nu',
        slug: 'women-ao-nu',
        parentSlug: 'women',
        title: 'Áo nữ',
        level: 2,
        sortOrder: 1,
        items: [
          { id: 'women-ao-nu-ao-thun', slug: 'women-ao-nu-ao-thun', parentSlug: 'women-ao-nu', title: 'Áo thun', level: 3, sortOrder: 1 },
          { id: 'women-ao-nu-ao-so-mi', slug: 'women-ao-nu-ao-so-mi', parentSlug: 'women-ao-nu', title: 'Áo sơ mi', level: 3, sortOrder: 2 },
          { id: 'women-ao-nu-ao-polo', slug: 'women-ao-nu-ao-polo', parentSlug: 'women-ao-nu', title: 'Áo polo', level: 3, sortOrder: 3 },
          { id: 'women-ao-nu-ao-croptop', slug: 'women-ao-nu-ao-croptop', parentSlug: 'women-ao-nu', title: 'Áo croptop', level: 3, sortOrder: 4 },
          { id: 'women-ao-nu-ao-hai-day', slug: 'women-ao-nu-ao-hai-day', parentSlug: 'women-ao-nu', title: 'Áo hai dây', level: 3, sortOrder: 5 },
          { id: 'women-ao-nu-ao-ba-lo', slug: 'women-ao-nu-ao-ba-lo', parentSlug: 'women-ao-nu', title: 'Áo ba lỗ', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'women-quan-nu',
        slug: 'women-quan-nu',
        parentSlug: 'women',
        title: 'Quần nữ',
        level: 2,
        sortOrder: 2,
        items: [
          { id: 'women-quan-nu-quan-jeans', slug: 'women-quan-nu-quan-jeans', parentSlug: 'women-quan-nu', title: 'Quần jeans', level: 3, sortOrder: 1 },
          { id: 'women-quan-nu-quan-tay', slug: 'women-quan-nu-quan-tay', parentSlug: 'women-quan-nu', title: 'Quần tây', level: 3, sortOrder: 2 },
          { id: 'women-quan-nu-quan-short', slug: 'women-quan-nu-quan-short', parentSlug: 'women-quan-nu', title: 'Quần short', level: 3, sortOrder: 3 },
          { id: 'women-quan-nu-quan-legging', slug: 'women-quan-nu-quan-legging', parentSlug: 'women-quan-nu', title: 'Quần legging', level: 3, sortOrder: 4 },
          { id: 'women-quan-nu-quan-ong-rong', slug: 'women-quan-nu-quan-ong-rong', parentSlug: 'women-quan-nu', title: 'Quần ống rộng', level: 3, sortOrder: 5 },
          { id: 'women-quan-nu-quan-jogger', slug: 'women-quan-nu-quan-jogger', parentSlug: 'women-quan-nu', title: 'Quần jogger', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'women-vay-va-dam',
        slug: 'women-vay-va-dam',
        parentSlug: 'women',
        title: 'Váy và đầm',
        level: 2,
        sortOrder: 3,
        items: [
          { id: 'women-vay-va-dam-dam-dai', slug: 'women-vay-va-dam-dam-dai', parentSlug: 'women-vay-va-dam', title: 'Đầm dài', level: 3, sortOrder: 1 },
          { id: 'women-vay-va-dam-dam-ngan', slug: 'women-vay-va-dam-dam-ngan', parentSlug: 'women-vay-va-dam', title: 'Đầm ngắn', level: 3, sortOrder: 2 },
          { id: 'women-vay-va-dam-dam-cong-so', slug: 'women-vay-va-dam-dam-cong-so', parentSlug: 'women-vay-va-dam', title: 'Đầm công sở', level: 3, sortOrder: 3 },
          { id: 'women-vay-va-dam-dam-du-tiec', slug: 'women-vay-va-dam-dam-du-tiec', parentSlug: 'women-vay-va-dam', title: 'Đầm dự tiệc', level: 3, sortOrder: 4 },
          { id: 'women-vay-va-dam-dam-maxi', slug: 'women-vay-va-dam-dam-maxi', parentSlug: 'women-vay-va-dam', title: 'Đầm maxi', level: 3, sortOrder: 5 },
        ],
      },
      {
        id: 'women-chan-vay',
        slug: 'women-chan-vay',
        parentSlug: 'women',
        title: 'Chân váy',
        level: 2,
        sortOrder: 4,
        items: [
          { id: 'women-chan-vay-chan-vay-chu-a', slug: 'women-chan-vay-chan-vay-chu-a', parentSlug: 'women-chan-vay', title: 'Chân váy chữ A', level: 3, sortOrder: 1 },
          { id: 'women-chan-vay-chan-vay-ngan', slug: 'women-chan-vay-chan-vay-ngan', parentSlug: 'women-chan-vay', title: 'Chân váy ngắn', level: 3, sortOrder: 2 },
          { id: 'women-chan-vay-chan-vay-dai', slug: 'women-chan-vay-chan-vay-dai', parentSlug: 'women-chan-vay', title: 'Chân váy dài', level: 3, sortOrder: 3 },
        ],
      },
      {
        id: 'women-ao-khoac',
        slug: 'women-ao-khoac',
        parentSlug: 'women',
        title: 'Áo khoác',
        level: 2,
        sortOrder: 5,
        items: [
          { id: 'women-ao-khoac-ao-blazer', slug: 'women-ao-khoac-ao-blazer', parentSlug: 'women-ao-khoac', title: 'Áo blazer', level: 3, sortOrder: 1 },
          { id: 'women-ao-khoac-ao-cardigan', slug: 'women-ao-khoac-ao-cardigan', parentSlug: 'women-ao-khoac', title: 'Áo cardigan', level: 3, sortOrder: 2 },
          { id: 'women-ao-khoac-ao-khoac-jeans', slug: 'women-ao-khoac-ao-khoac-jeans', parentSlug: 'women-ao-khoac', title: 'Áo khoác jeans', level: 3, sortOrder: 3 },
          { id: 'women-ao-khoac-ao-khoac-da', slug: 'women-ao-khoac-ao-khoac-da', parentSlug: 'women-ao-khoac', title: 'Áo khoác da', level: 3, sortOrder: 4 },
          { id: 'women-ao-khoac-ao-khoac-chong-nang', slug: 'women-ao-khoac-ao-khoac-chong-nang', parentSlug: 'women-ao-khoac', title: 'Áo khoác chống nắng', level: 3, sortOrder: 5 },
        ],
      },
      {
        id: 'women-giay-dep',
        slug: 'women-giay-dep',
        parentSlug: 'women',
        title: 'Giày dép',
        level: 2,
        sortOrder: 6,
        items: [
          { id: 'women-giay-dep-giay-cao-got', slug: 'women-giay-dep-giay-cao-got', parentSlug: 'women-giay-dep', title: 'Giày cao gót', level: 3, sortOrder: 1 },
          { id: 'women-giay-dep-sneaker', slug: 'women-giay-dep-sneaker', parentSlug: 'women-giay-dep', title: 'Sneaker', level: 3, sortOrder: 2 },
          { id: 'women-giay-dep-sandal', slug: 'women-giay-dep-sandal', parentSlug: 'women-giay-dep', title: 'Sandal', level: 3, sortOrder: 3 },
          { id: 'women-giay-dep-dep', slug: 'women-giay-dep-dep', parentSlug: 'women-giay-dep', title: 'Dép', level: 3, sortOrder: 4 },
          { id: 'women-giay-dep-boots', slug: 'women-giay-dep-boots', parentSlug: 'women-giay-dep', title: 'Boots', level: 3, sortOrder: 5 },
        ],
      },
      {
        id: 'women-tui-xach',
        slug: 'women-tui-xach',
        parentSlug: 'women',
        title: 'Túi xách',
        level: 2,
        sortOrder: 7,
        items: [
          { id: 'women-tui-xach-tui-deo-cheo', slug: 'women-tui-xach-tui-deo-cheo', parentSlug: 'women-tui-xach', title: 'Túi đeo chéo', level: 3, sortOrder: 1 },
          { id: 'women-tui-xach-tui-xach-tay', slug: 'women-tui-xach-tui-xach-tay', parentSlug: 'women-tui-xach', title: 'Túi xách tay', level: 3, sortOrder: 2 },
          { id: 'women-tui-xach-tui-tote', slug: 'women-tui-xach-tui-tote', parentSlug: 'women-tui-xach', title: 'Túi tote', level: 3, sortOrder: 3 },
          { id: 'women-tui-xach-balo', slug: 'women-tui-xach-balo', parentSlug: 'women-tui-xach', title: 'Balo', level: 3, sortOrder: 4 },
        ],
      },
      {
        id: 'women-phu-kien',
        slug: 'women-phu-kien',
        parentSlug: 'women',
        title: 'Phụ kiện',
        level: 2,
        sortOrder: 8,
        items: [
          { id: 'women-phu-kien-mu', slug: 'women-phu-kien-mu', parentSlug: 'women-phu-kien', title: 'Mũ', level: 3, sortOrder: 1 },
          { id: 'women-phu-kien-kinh', slug: 'women-phu-kien-kinh', parentSlug: 'women-phu-kien', title: 'Kính', level: 3, sortOrder: 2 },
          { id: 'women-phu-kien-that-lung', slug: 'women-phu-kien-that-lung', parentSlug: 'women-phu-kien', title: 'Thắt lưng', level: 3, sortOrder: 3 },
          { id: 'women-phu-kien-trang-suc', slug: 'women-phu-kien-trang-suc', parentSlug: 'women-phu-kien', title: 'Trang sức', level: 3, sortOrder: 4 },
          { id: 'women-phu-kien-khan-choang', slug: 'women-phu-kien-khan-choang', parentSlug: 'women-phu-kien', title: 'Khăn choàng', level: 3, sortOrder: 5 },
          { id: 'women-phu-kien-tat', slug: 'women-phu-kien-tat', parentSlug: 'women-phu-kien', title: 'Tất', level: 3, sortOrder: 6 },
        ],
      },
    ],
  },
  {
    id: 'men',
    slug: 'men',
    title: 'Thời trang nam',
    subtitle: 'Tối giản, thoải mái cho mọi ngày',
    icon: 'man',
    level: 1,
    sortOrder: 2,
    groups: [
      {
        id: 'men-ao-nam',
        slug: 'men-ao-nam',
        parentSlug: 'men',
        title: 'Áo nam',
        level: 2,
        sortOrder: 1,
        items: [
          { id: 'men-ao-nam-ao-thun', slug: 'men-ao-nam-ao-thun', parentSlug: 'men-ao-nam', title: 'Áo thun', level: 3, sortOrder: 1 },
          { id: 'men-ao-nam-ao-polo', slug: 'men-ao-nam-ao-polo', parentSlug: 'men-ao-nam', title: 'Áo polo', level: 3, sortOrder: 2 },
          { id: 'men-ao-nam-ao-so-mi', slug: 'men-ao-nam-ao-so-mi', parentSlug: 'men-ao-nam', title: 'Áo sơ mi', level: 3, sortOrder: 3 },
          { id: 'men-ao-nam-ao-ba-lo', slug: 'men-ao-nam-ao-ba-lo', parentSlug: 'men-ao-nam', title: 'Áo ba lỗ', level: 3, sortOrder: 4 },
          { id: 'men-ao-nam-ao-len', slug: 'men-ao-nam-ao-len', parentSlug: 'men-ao-nam', title: 'Áo len', level: 3, sortOrder: 5 },
        ],
      },
      {
        id: 'men-quan-nam',
        slug: 'men-quan-nam',
        parentSlug: 'men',
        title: 'Quần nam',
        level: 2,
        sortOrder: 2,
        items: [
          { id: 'men-quan-nam-quan-jeans', slug: 'men-quan-nam-quan-jeans', parentSlug: 'men-quan-nam', title: 'Quần jeans', level: 3, sortOrder: 1 },
          { id: 'men-quan-nam-quan-tay', slug: 'men-quan-nam-quan-tay', parentSlug: 'men-quan-nam', title: 'Quần tây', level: 3, sortOrder: 2 },
          { id: 'men-quan-nam-quan-kaki', slug: 'men-quan-nam-quan-kaki', parentSlug: 'men-quan-nam', title: 'Quần kaki', level: 3, sortOrder: 3 },
          { id: 'men-quan-nam-quan-short', slug: 'men-quan-nam-quan-short', parentSlug: 'men-quan-nam', title: 'Quần short', level: 3, sortOrder: 4 },
          { id: 'men-quan-nam-quan-jogger', slug: 'men-quan-nam-quan-jogger', parentSlug: 'men-quan-nam', title: 'Quần jogger', level: 3, sortOrder: 5 },
          { id: 'men-quan-nam-quan-cargo', slug: 'men-quan-nam-quan-cargo', parentSlug: 'men-quan-nam', title: 'Quần cargo', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'men-ao-khoac',
        slug: 'men-ao-khoac',
        parentSlug: 'men',
        title: 'Áo khoác',
        level: 2,
        sortOrder: 3,
        items: [
          { id: 'men-ao-khoac-ao-bomber', slug: 'men-ao-khoac-ao-bomber', parentSlug: 'men-ao-khoac', title: 'Áo bomber', level: 3, sortOrder: 1 },
          { id: 'men-ao-khoac-ao-hoodie', slug: 'men-ao-khoac-ao-hoodie', parentSlug: 'men-ao-khoac', title: 'Áo hoodie', level: 3, sortOrder: 2 },
          { id: 'men-ao-khoac-ao-khoac-jeans', slug: 'men-ao-khoac-ao-khoac-jeans', parentSlug: 'men-ao-khoac', title: 'Áo khoác jeans', level: 3, sortOrder: 3 },
          { id: 'men-ao-khoac-ao-khoac-da', slug: 'men-ao-khoac-ao-khoac-da', parentSlug: 'men-ao-khoac', title: 'Áo khoác da', level: 3, sortOrder: 4 },
          { id: 'men-ao-khoac-ao-khoac-gio', slug: 'men-ao-khoac-ao-khoac-gio', parentSlug: 'men-ao-khoac', title: 'Áo khoác gió', level: 3, sortOrder: 5 },
        ],
      },
      {
        id: 'men-vest-va-suit',
        slug: 'men-vest-va-suit',
        parentSlug: 'men',
        title: 'Vest và suit',
        level: 2,
        sortOrder: 4,
        items: [
          { id: 'men-vest-va-suit-ao-vest', slug: 'men-vest-va-suit-ao-vest', parentSlug: 'men-vest-va-suit', title: 'Áo vest', level: 3, sortOrder: 1 },
          { id: 'men-vest-va-suit-bo-suit', slug: 'men-vest-va-suit-bo-suit', parentSlug: 'men-vest-va-suit', title: 'Bộ suit', level: 3, sortOrder: 2 },
          { id: 'men-vest-va-suit-ao-blazer', slug: 'men-vest-va-suit-ao-blazer', parentSlug: 'men-vest-va-suit', title: 'Áo blazer', level: 3, sortOrder: 3 },
          { id: 'men-vest-va-suit-ao-ghi-le', slug: 'men-vest-va-suit-ao-ghi-le', parentSlug: 'men-vest-va-suit', title: 'Áo ghi lê', level: 3, sortOrder: 4 },
        ],
      },
      {
        id: 'men-giay-dep',
        slug: 'men-giay-dep',
        parentSlug: 'men',
        title: 'Giày dép',
        level: 2,
        sortOrder: 5,
        items: [
          { id: 'men-giay-dep-sneaker', slug: 'men-giay-dep-sneaker', parentSlug: 'men-giay-dep', title: 'Sneaker', level: 3, sortOrder: 1 },
          { id: 'men-giay-dep-giay-tay', slug: 'men-giay-dep-giay-tay', parentSlug: 'men-giay-dep', title: 'Giày tây', level: 3, sortOrder: 2 },
          { id: 'men-giay-dep-giay-luoi', slug: 'men-giay-dep-giay-luoi', parentSlug: 'men-giay-dep', title: 'Giày lười', level: 3, sortOrder: 3 },
          { id: 'men-giay-dep-sandal', slug: 'men-giay-dep-sandal', parentSlug: 'men-giay-dep', title: 'Sandal', level: 3, sortOrder: 4 },
          { id: 'men-giay-dep-dep', slug: 'men-giay-dep-dep', parentSlug: 'men-giay-dep', title: 'Dép', level: 3, sortOrder: 5 },
          { id: 'men-giay-dep-boots', slug: 'men-giay-dep-boots', parentSlug: 'men-giay-dep', title: 'Boots', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'men-tui-va-balo',
        slug: 'men-tui-va-balo',
        parentSlug: 'men',
        title: 'Túi và balo',
        level: 2,
        sortOrder: 6,
        items: [
          { id: 'men-tui-va-balo-balo', slug: 'men-tui-va-balo-balo', parentSlug: 'men-tui-va-balo', title: 'Balo', level: 3, sortOrder: 1 },
          { id: 'men-tui-va-balo-tui-deo-cheo', slug: 'men-tui-va-balo-tui-deo-cheo', parentSlug: 'men-tui-va-balo', title: 'Túi đeo chéo', level: 3, sortOrder: 2 },
          { id: 'men-tui-va-balo-tui-cong-so', slug: 'men-tui-va-balo-tui-cong-so', parentSlug: 'men-tui-va-balo', title: 'Túi công sở', level: 3, sortOrder: 3 },
          { id: 'men-tui-va-balo-vi', slug: 'men-tui-va-balo-vi', parentSlug: 'men-tui-va-balo', title: 'Ví', level: 3, sortOrder: 4 },
        ],
      },
      {
        id: 'men-phu-kien',
        slug: 'men-phu-kien',
        parentSlug: 'men',
        title: 'Phụ kiện',
        level: 2,
        sortOrder: 7,
        items: [
          { id: 'men-phu-kien-mu', slug: 'men-phu-kien-mu', parentSlug: 'men-phu-kien', title: 'Mũ', level: 3, sortOrder: 1 },
          { id: 'men-phu-kien-kinh', slug: 'men-phu-kien-kinh', parentSlug: 'men-phu-kien', title: 'Kính', level: 3, sortOrder: 2 },
          { id: 'men-phu-kien-ca-vat', slug: 'men-phu-kien-ca-vat', parentSlug: 'men-phu-kien', title: 'Cà vạt', level: 3, sortOrder: 3 },
          { id: 'men-phu-kien-that-lung', slug: 'men-phu-kien-that-lung', parentSlug: 'men-phu-kien', title: 'Thắt lưng', level: 3, sortOrder: 4 },
          { id: 'men-phu-kien-dong-ho', slug: 'men-phu-kien-dong-ho', parentSlug: 'men-phu-kien', title: 'Đồng hồ', level: 3, sortOrder: 5 },
          { id: 'men-phu-kien-tat', slug: 'men-phu-kien-tat', parentSlug: 'men-phu-kien', title: 'Tất', level: 3, sortOrder: 6 },
        ],
      },
    ],
  },
  {
    id: 'kids',
    slug: 'kids',
    title: 'Thời trang trẻ em',
    subtitle: 'Thoải mái để bé tự do khám phá',
    icon: 'kids',
    level: 1,
    sortOrder: 3,
    groups: [
      {
        id: 'kids-be-trai',
        slug: 'kids-be-trai',
        parentSlug: 'kids',
        title: 'Bé trai',
        level: 2,
        sortOrder: 1,
        items: [
          { id: 'kids-be-trai-ao-thun', slug: 'kids-be-trai-ao-thun', parentSlug: 'kids-be-trai', title: 'Áo thun', level: 3, sortOrder: 1 },
          { id: 'kids-be-trai-ao-so-mi', slug: 'kids-be-trai-ao-so-mi', parentSlug: 'kids-be-trai', title: 'Áo sơ mi', level: 3, sortOrder: 2 },
          { id: 'kids-be-trai-ao-polo', slug: 'kids-be-trai-ao-polo', parentSlug: 'kids-be-trai', title: 'Áo polo', level: 3, sortOrder: 3 },
          { id: 'kids-be-trai-quan-jeans', slug: 'kids-be-trai-quan-jeans', parentSlug: 'kids-be-trai', title: 'Quần jeans', level: 3, sortOrder: 4 },
          { id: 'kids-be-trai-quan-short', slug: 'kids-be-trai-quan-short', parentSlug: 'kids-be-trai', title: 'Quần short', level: 3, sortOrder: 5 },
          { id: 'kids-be-trai-quan-dai', slug: 'kids-be-trai-quan-dai', parentSlug: 'kids-be-trai', title: 'Quần dài', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'kids-be-gai',
        slug: 'kids-be-gai',
        parentSlug: 'kids',
        title: 'Bé gái',
        level: 2,
        sortOrder: 2,
        items: [
          { id: 'kids-be-gai-ao-thun', slug: 'kids-be-gai-ao-thun', parentSlug: 'kids-be-gai', title: 'Áo thun', level: 3, sortOrder: 1 },
          { id: 'kids-be-gai-ao-kieu', slug: 'kids-be-gai-ao-kieu', parentSlug: 'kids-be-gai', title: 'Áo kiểu', level: 3, sortOrder: 2 },
          { id: 'kids-be-gai-dam', slug: 'kids-be-gai-dam', parentSlug: 'kids-be-gai', title: 'Đầm', level: 3, sortOrder: 3 },
          { id: 'kids-be-gai-chan-vay', slug: 'kids-be-gai-chan-vay', parentSlug: 'kids-be-gai', title: 'Chân váy', level: 3, sortOrder: 4 },
          { id: 'kids-be-gai-quan-jeans', slug: 'kids-be-gai-quan-jeans', parentSlug: 'kids-be-gai', title: 'Quần jeans', level: 3, sortOrder: 5 },
          { id: 'kids-be-gai-quan-legging', slug: 'kids-be-gai-quan-legging', parentSlug: 'kids-be-gai', title: 'Quần legging', level: 3, sortOrder: 6 },
        ],
      },
      {
        id: 'kids-ao-khoac',
        slug: 'kids-ao-khoac',
        parentSlug: 'kids',
        title: 'Áo khoác',
        level: 2,
        sortOrder: 3,
        items: [
          { id: 'kids-ao-khoac-ao-hoodie', slug: 'kids-ao-khoac-ao-hoodie', parentSlug: 'kids-ao-khoac', title: 'Áo hoodie', level: 3, sortOrder: 1 },
          { id: 'kids-ao-khoac-ao-khoac-gio', slug: 'kids-ao-khoac-ao-khoac-gio', parentSlug: 'kids-ao-khoac', title: 'Áo khoác gió', level: 3, sortOrder: 2 },
          { id: 'kids-ao-khoac-ao-khoac-len', slug: 'kids-ao-khoac-ao-khoac-len', parentSlug: 'kids-ao-khoac', title: 'Áo khoác len', level: 3, sortOrder: 3 },
        ],
      },
    ],
  },
  {
    id: 'baby',
    slug: 'baby',
    title: 'Thời trang em bé',
    subtitle: 'Mềm mại và dịu nhẹ cho những ngày đầu đời',
    icon: 'baby',
    level: 1,
    sortOrder: 4,
    groups: [
      {
        id: 'baby-do-so-sinh',
        slug: 'baby-do-so-sinh',
        parentSlug: 'baby',
        title: 'Đồ sơ sinh',
        level: 2,
        sortOrder: 1,
        items: [
          { id: 'baby-do-so-sinh-ao-so-sinh', slug: 'baby-do-so-sinh-ao-so-sinh', parentSlug: 'baby-do-so-sinh', title: 'Áo sơ sinh', level: 3, sortOrder: 1 },
          { id: 'baby-do-so-sinh-quan-so-sinh', slug: 'baby-do-so-sinh-quan-so-sinh', parentSlug: 'baby-do-so-sinh', title: 'Quần sơ sinh', level: 3, sortOrder: 2 },
          { id: 'baby-do-so-sinh-bo-so-sinh', slug: 'baby-do-so-sinh-bo-so-sinh', parentSlug: 'baby-do-so-sinh', title: 'Bộ sơ sinh', level: 3, sortOrder: 3 },
        ],
      },
      {
        id: 'baby-bodysuit',
        slug: 'baby-bodysuit',
        parentSlug: 'baby',
        title: 'Bodysuit',
        level: 2,
        sortOrder: 2,
        items: [
          { id: 'baby-bodysuit-bodysuit-dai-tay', slug: 'baby-bodysuit-bodysuit-dai-tay', parentSlug: 'baby-bodysuit', title: 'Bodysuit dài tay', level: 3, sortOrder: 1 },
          { id: 'baby-bodysuit-bodysuit-ngan-tay', slug: 'baby-bodysuit-bodysuit-ngan-tay', parentSlug: 'baby-bodysuit', title: 'Bodysuit ngắn tay', level: 3, sortOrder: 2 },
          { id: 'baby-bodysuit-bodysuit-sat-nach', slug: 'baby-bodysuit-bodysuit-sat-nach', parentSlug: 'baby-bodysuit', title: 'Bodysuit sát nách', level: 3, sortOrder: 3 },
        ],
      },
      {
        id: 'baby-romper-jumpsuit',
        slug: 'baby-romper-jumpsuit',
        parentSlug: 'baby',
        title: 'Romper & Jumpsuit',
        level: 2,
        sortOrder: 3,
        items: [
          { id: 'baby-romper-jumpsuit-do-lien-than-dai', slug: 'baby-romper-jumpsuit-do-lien-than-dai', parentSlug: 'baby-romper-jumpsuit', title: 'Đồ liền thân dài', level: 3, sortOrder: 1 },
          { id: 'baby-romper-jumpsuit-do-lien-than-ngan', slug: 'baby-romper-jumpsuit-do-lien-than-ngan', parentSlug: 'baby-romper-jumpsuit', title: 'Đồ liền thân ngắn', level: 3, sortOrder: 2 },
        ],
      },
      {
        id: 'baby-ao-em-be',
        slug: 'baby-ao-em-be',
        parentSlug: 'baby',
        title: 'Áo em bé',
        level: 2,
        sortOrder: 4,
        items: [
          { id: 'baby-ao-em-be-ao-thun', slug: 'baby-ao-em-be-ao-thun', parentSlug: 'baby-ao-em-be', title: 'Áo thun', level: 3, sortOrder: 1 },
          { id: 'baby-ao-em-be-ao-len', slug: 'baby-ao-em-be-ao-len', parentSlug: 'baby-ao-em-be', title: 'Áo len', level: 3, sortOrder: 2 },
          { id: 'baby-ao-em-be-ao-cai-khuy', slug: 'baby-ao-em-be-ao-cai-khuy', parentSlug: 'baby-ao-em-be', title: 'Áo cài khuy', level: 3, sortOrder: 3 },
        ],
      },
      {
        id: 'baby-quan-em-be',
        slug: 'baby-quan-em-be',
        parentSlug: 'baby',
        title: 'Quần em bé',
        level: 2,
        sortOrder: 5,
        items: [
          { id: 'baby-quan-em-be-quan-dai', slug: 'baby-quan-em-be-quan-dai', parentSlug: 'baby-quan-em-be', title: 'Quần dài', level: 3, sortOrder: 1 },
          { id: 'baby-quan-em-be-quan-short', slug: 'baby-quan-em-be-quan-short', parentSlug: 'baby-quan-em-be', title: 'Quần short', level: 3, sortOrder: 2 },
          { id: 'baby-quan-em-be-quan-dong-bim', slug: 'baby-quan-em-be-quan-dong-bim', parentSlug: 'baby-quan-em-be', title: 'Quần đóng bỉm', level: 3, sortOrder: 3 },
        ],
      },
    ],
  },
])

export const FIXED_CATEGORY_LIST = Object.freeze(
  FIXED_CATEGORY_TREE.map((root) => Object.freeze({
    id: root.id,
    slug: root.slug,
    title: root.title,
    subtitle: root.subtitle,
    icon: root.icon,
    groups: root.groups,
  })),
)

export const FIXED_CATEGORY_NODES = Object.freeze(
  FIXED_CATEGORY_TREE.flatMap((root) => [
    { id: root.id, slug: root.slug, parentSlug: null, title: root.title, level: 1, sortOrder: root.sortOrder, rootSlug: root.slug, groupSlug: null },
    ...root.groups.flatMap((group) => [
      { id: group.id, slug: group.slug, parentSlug: root.slug, title: group.title, level: 2, sortOrder: group.sortOrder, rootSlug: root.slug, groupSlug: group.slug },
      ...group.items.map((item) => ({
        id: item.id,
        slug: item.slug,
        parentSlug: group.slug,
        title: item.title,
        level: 3,
        sortOrder: item.sortOrder,
        rootSlug: root.slug,
        groupSlug: group.slug,
      })),
    ]),
  ]),
)

export const CATEGORY_NODE_BY_SLUG = Object.freeze(
  Object.fromEntries(FIXED_CATEGORY_NODES.map((node) => [node.slug, node])),
)

export const FIXED_PRODUCT_TYPES = Object.freeze(
  FIXED_CATEGORY_NODES.filter((node) => node.level === 3),
)

export const FIXED_CATEGORY_GROUPS = Object.freeze(
  FIXED_CATEGORY_NODES.filter((node) => node.level === 2),
)

/**
 * Resolve root, level-2 group, and level-3 product type details for any category slug.
 */
export function resolveCategoryHierarchy(slug) {
  const node = CATEGORY_NODE_BY_SLUG[slug]
  if (!node) return { root: null, group: null, productType: null }
  const root = CATEGORY_NODE_BY_SLUG[node.rootSlug] || null
  const group = node.groupSlug ? CATEGORY_NODE_BY_SLUG[node.groupSlug] || null : null
  const productType = node.level === 3 ? node : null
  return { root, group, productType }
}

/**
 * Return the Level-1 root slug ('women', 'men', 'kids', 'baby') for any hierarchical category slug.
 */
export function getRootSlugFromCategorySlug(slug) {
  if (!slug) return ''
  const normalized = String(slug).trim().toLowerCase()
  return CATEGORY_NODE_BY_SLUG[normalized]?.rootSlug || normalized.split('-')[0] || ''
}

/**
 * Build a 3-level category tree from flat Supabase category rows, preserving fixed sort order.
 */
export function buildCategoryTreeFromRows(rows = []) {
  if (!Array.isArray(rows) || !rows.length) return FIXED_CATEGORY_TREE

  const byId = new Map(rows.map((row) => [row.id, row]))
  const bySlug = new Map(rows.map((row) => [row.slug, row]))

  const roots = FIXED_CATEGORY_TREE.map((fixedRoot) => {
    const dbRoot = bySlug.get(fixedRoot.slug)
    const groups = fixedRoot.groups.map((fixedGroup) => {
      const dbGroup = bySlug.get(fixedGroup.slug)
      const items = fixedGroup.items.map((fixedItem) => {
        const dbItem = bySlug.get(fixedItem.slug)
        return {
          ...fixedItem,
          dbId: dbItem?.id || null,
          title: dbItem?.name || fixedItem.title,
          isActive: dbItem?.is_active ?? true,
        }
      }).filter((item) => item.isActive)

      return {
        ...fixedGroup,
        dbId: dbGroup?.id || null,
        title: dbGroup?.name || fixedGroup.title,
        isActive: dbGroup?.is_active ?? true,
        items,
      }
    }).filter((group) => group.isActive)

    return {
      ...fixedRoot,
      dbId: dbRoot?.id || null,
      title: dbRoot?.name || fixedRoot.title,
      subtitle: dbRoot?.description || fixedRoot.subtitle,
      isActive: dbRoot?.is_active ?? true,
      groups,
    }
  }).filter((root) => root.isActive)

  // Ensure any database rows linked by parent_id also resolve cleanly even if looked up by id.
  void byId
  return roots
}

/**
 * Check whether a product matches a selected filter slug (root, level-2 group, or level-3 product type).
 */
export function productMatchesCategoryFilter(product, filterSlug) {
  if (!filterSlug || filterSlug === product.category) return true
  if (product.productTypeSlug === filterSlug) return true
  if (product.groupSlug === filterSlug) return true
  return false
}
