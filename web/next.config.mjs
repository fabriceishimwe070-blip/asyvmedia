/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Legacy URLs keep working even though the PHP runtime files were retired:
  // page links map to their React replacements, the API endpoint is handled by
  // the Node route, and local media still comes from the original uploads/ folder.
  async rewrites() {
    return [
      { source: '/api.php', destination: '/api' },
      { source: '/index.php', destination: '/' },
      { source: '/login.php', destination: '/login' },
      { source: '/forgot-password.php', destination: '/forgot-password' },
      { source: '/member.php', destination: '/member' },
      { source: '/admin.php', destination: '/admin' },
      { source: '/admin_members.php', destination: '/admin_members' },
      { source: '/live.php/:id', destination: '/live/:id' },
      { source: '/live.php', destination: '/live' },
      { source: '/uploads/:path*', destination: '/media/:path*' },
      { source: '/themes/:path*', destination: '/media/themes/:path*' }
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '12mb' }
  }
};

export default nextConfig;
