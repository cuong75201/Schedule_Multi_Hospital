

const Footer = () => {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl">
      <div className="max-w-[1240px] mx-auto px-page-margin flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span
            className="font-headline text-title-md text-on-surface"
            data-design-text-token="title-md"
          >
            CarePath
          </span>
          <span
            className="font-body text-body-sm text-on-surface-variant"
            data-design-text-token="body-sm"
          >
            · Hệ thống đặt lịch &amp; điều phối bệnh viện
          </span>
        </div>
        <div className="flex items-center gap-gutter-lg font-body text-body-sm text-on-surface-variant">
          <span data-design-text-token="body-sm">
            Múi giờ: Asia/Ho_Chi_Minh
          </span>
          <span data-design-text-token="body-sm">
            Hỗ trợ kỹ thuật: 1900 1234
          </span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
