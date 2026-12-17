const base = process.env.NEXT_PUBLIC_API_BASE;
if (base && !/^\/api\/?$/.test(base)) {
  const url = new URL(base);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    /[?#\\\s]/.test(base) ||
    !/^https?:\/\//.test(base)
  ) {
    throw new Error(
      "Use /api or a credential-free HTTPS API URL. HTTP is only allowed on loopback.",
    );
  }
}

export default {
  devIndicators: false,
  transpilePackages: ["@enab/shared"],
  experimental: { cpus: 2 },
};
