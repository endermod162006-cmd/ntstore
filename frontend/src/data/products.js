const photo = (id, width = 720) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`

const raw = {
  women: [
    ['women-01', 'Đầm linen tay phồng thanh lịch', 399000, 499000, 5300, 'photo-1539109136881-3be0616acf4b'],
    ['women-02', 'Áo cardigan len mềm dáng rộng', 279000, 349000, 3900, 'photo-1483985988355-763728e1935b'],
    ['women-03', 'Áo sơ mi nơ cổ sáng trọng', 329000, 389000, 2800, 'photo-1485230895905-ec40ba36b9bc'],
    ['women-04', 'Chân váy chữ A lưng cao', 249000, 299000, 2600, 'photo-1490481651871-ab68de25d43d'],
    ['women-05', 'Áo blazer nữ dáng suông', 559000, 699000, 2400, 'photo-1551232864-3f0890e580d9'],
    ['women-06', 'Áo cardigan kẻ sọc nhẹ', 299000, 369000, 1900, 'photo-1434389677669-e08b4cac3105'],
    ['women-07', 'Đầm midi hoa nhí mùa hè', 429000, null, 1500, 'photo-1515886657613-9f3515b0c78f'],
    ['women-08', 'Áo kiểu cổ vuông phối nơ', 269000, 329000, 1100, 'photo-1529139574466-a303027c1d8b'],
  ],
  men: [
    ['men-01', 'Áo polo nam basic', 299000, 379000, 6100, 'photo-1618354691373-d851c5c3a990'],
    ['men-02', 'Áo sơ mi nam dài tay', 329000, 399000, 3700, 'photo-1596755094514-f87e34085b2c'],
    ['men-03', 'Áo hoodie nam form rộng', 459000, 559000, 3400, 'photo-1556821840-3a63f95609a7'],
    ['men-04', 'Áo khoác bomber nam', 599000, 749000, 3500, 'photo-1551028719-00167b16eac5'],
    ['men-05', 'Áo len nam cổ tròn', 379000, 459000, 2700, 'photo-1618354691229-88d47f285158'],
    ['men-06', 'Quần kaki nam túi hộp', 399000, 499000, 2100, 'photo-1473966968600-fa801b869a1a'],
    ['men-07', 'Áo thun cotton cổ tròn', 199000, null, 1800, 'photo-1521572163474-6864f9cf17ab'],
    ['men-08', 'Áo khoác denim phối đồ', 649000, 799000, 1200, 'photo-1551028719-00167b16eac5'],
  ],
  kids: [
    ['kids-01', 'Đầm bé gái họa nhí', 249000, 309000, 4200, 'photo-1487546511569-62a31e1c607c'],
    ['kids-02', 'Áo hoodie bé trai hình gấu', 279000, 339000, 2900, 'photo-1742541755766-f8495b15bc98'],
    ['kids-03', 'Áo cardigan bé gái', 259000, 319000, 3100, 'photo-1645458455677-9b63212e5c80'],
    ['kids-04', 'Áo polo bé trai kẻ sọc', 229000, 279000, 2400, 'photo-1604694059170-4e97188079a8'],
    ['kids-05', 'Quần yếm bé gái denim', 299000, 369000, 3600, 'photo-1645458455677-9b63212e5c80'],
    ['kids-06', 'Áo khoác gió bé trai', 319000, 399000, 2200, 'photo-1604694059170-4e97188079a8'],
    ['kids-07', 'Bộ cotton năng động cho bé', 289000, null, 1900, 'photo-1742541755766-f8495b15bc98'],
    ['kids-08', 'Váy công chúa tay bèo', 339000, 419000, 1300, 'photo-1487546511569-62a31e1c607c'],
  ],
  baby: [
    ['baby-01', 'Bộ body liền thân cho bé', 229000, 279000, 5000, 'photo-1622290319146-7b63df48a635'],
    ['baby-02', 'Bộ quần áo sơ sinh cotton', 189000, 239000, 3800, 'photo-1766918780914-5df4a5a98c44'],
    ['baby-03', 'Body sơ sinh cổ tròn', 159000, 199000, 3200, 'photo-1766918780916-228d10b071be'],
    ['baby-04', 'Áo body dài tay cho bé', 179000, 219000, 2700, 'photo-1768198566391-298fc185bf1d'],
    ['baby-05', 'Bộ sơ sinh 3 món cotton', 259000, null, 3000, 'photo-1764665818844-7cb4f51935d5'],
    ['baby-06', 'Chăn ủ sơ sinh cao cấp', 299000, 369000, 2800, 'photo-1760727772969-cb5cd59c6f30'],
    ['baby-07', 'Mũ cotton mềm cho trẻ sơ sinh', 89000, 109000, 1800, 'photo-1766918780914-5df4a5a98c44'],
    ['baby-08', 'Bộ bao tay và vớ cotton', 79000, null, 1400, 'photo-1766918780916-228d10b071be'],
  ],
}

export const categories = [
  { id: 'women', title: 'Thời trang nữ', subtitle: 'Đầm, áo, quần và những lựa chọn dễ phối', icon: 'woman' },
  { id: 'men', title: 'Thời trang nam', subtitle: 'Tối giản, thoải mái cho mọi ngày', icon: 'man' },
  { id: 'kids', title: 'Dành cho trẻ em', subtitle: 'Thoải mái để bé tự do khám phá', icon: 'kids' },
  { id: 'baby', title: 'Đồ sơ sinh', subtitle: 'Mềm mại và dịu nhẹ cho những ngày đầu đời', icon: 'baby' },
]

export const productsByCategory = Object.fromEntries(
  Object.entries(raw).map(([category, items]) => [category, items.map(([id, name, price, originalPrice, soldCount, image]) => ({
    id,
    category,
    name,
    price,
    originalPrice,
    soldCount,
    image: photo(image),
    isDemo: true,
  })).sort((a, b) => b.soldCount - a.soldCount || a.id.localeCompare(b.id))]),
)

export const formatPrice = (value) => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(value)

export const formatSold = (value) => new Intl.NumberFormat('vi-VN').format(value)
