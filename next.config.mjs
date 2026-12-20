/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['26.24.166.124'],
  // Trang danh sách đánh giá cũ đã gộp vào trang cá nhân (/me) và luồng Reflect
  async redirects() {
    return [
      { source: '/evaluate', destination: '/me', permanent: false },
      { source: '/evaluate/:id', destination: '/me', permanent: false },
    ];
  },
};
export default nextConfig;
