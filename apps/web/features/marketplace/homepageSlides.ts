export type CampaignSlide = readonly [
  title: string,
  accent: string,
  caption: string,
  action: string,
  href: string,
  image: string,
  alt: string,
];

// Keep every call to action useful when a catalog filter has no matches.
export function homepageSlides({
  hasMade,
  hasPlates,
  hasStory,
}: {
  hasMade: boolean;
  hasPlates: boolean;
  hasStory: (id: string) => boolean;
}): CampaignSlide[] {
  const slides: CampaignSlide[] = [
    [
      "Mỗi sản phẩm.",
      "Một khả năng.",
      hasMade
        ? "Khám phá những sản phẩm do người khuyết tật tham gia sản xuất."
        : "Ghé thăm các gian hàng và gặp những người làm nghề trên enab.",
      hasMade ? "Khám phá ngay" : "Xem gian hàng",
      hasMade ? "/products?made=1" : "/stores",
      "/campaign/maker.webp",
      "Người thợ ngồi xe lăn giới thiệu chiếc túi đan tại xưởng",
    ],
  ];
  if (hasStory("weave"))
    slides.push([
      "Từng sợi mây.",
      "Một chiếc giỏ.",
      "Gặp những người thợ đưa chất liệu tự nhiên vào cuộc sống hằng ngày.",
      "Đọc câu chuyện",
      "/stories/detail?id=weave",
      "/campaign/weave.webp",
      "Đôi tay người thợ đan miệng giỏ mây",
    ]);
  if (hasPlates || hasStory("ceramic"))
    slides.push([
      "Gốm thủ công.",
      "Dấu ấn riêng.",
      hasPlates
        ? "Tìm những món đồ gốm cho bàn ăn và góc bếp của bạn."
        : "Từ nắm đất trên bàn xoay đến chiếc bát trong bữa cơm gia đình.",
      hasPlates ? "Xem bộ sưu tập" : "Đọc câu chuyện",
      hasPlates ? "/products?q=đĩa" : "/stories/detail?id=ceramic",
      "/campaign/ceramic.webp",
      "Người thợ tạo hình chiếc bát gốm trên bàn xoay",
    ]);
  return slides;
}
