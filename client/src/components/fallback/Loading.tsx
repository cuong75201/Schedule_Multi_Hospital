const Loading = () => {
  return (
    <div>
      <div
        className="w-full h-1 bg-primary-soft overflow-hidden"
        role="progressbar"
        aria-label="Đang tải trang"
      >
        <div className="h-full w-1/2 bg-primary animate-carepath-progress"></div>
      </div>

      <main className="flex-1 flex items-center justify-center px-page-margin py-section">
        <section
          aria-live="polite"
          aria-busy="true"
          className="w-full max-w-md bg-surface-container-lowest rounded-xl p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-lg"
        >
          <div className="relative w-16 h-16 flex items-center justify-center">
            <span
              className="absolute inset-0 rounded-full border-4 border-primary-soft border-t-primary animate-spin"
              aria-hidden="true"
            ></span>
            <span className="w-11 h-11 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center">
              <span
                className="material-symbols-outlined text-[24px]"
                aria-hidden="true"
              >
                medical_services
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h1
              className="font-headline text-headline-sm text-on-surface"
              data-design-text-token="headline-sm"
            >
              Đang chuyển trang...
            </h1>
            <p
              className="font-body text-body-md text-on-surface-variant text-pretty"
              data-design-text-token="body-md"
            >
              Hệ thống đang đồng bộ dữ liệu.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Loading;
