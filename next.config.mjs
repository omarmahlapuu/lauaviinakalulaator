const apiOrigin = process.env.API_ORIGIN;
if (apiOrigin && (!/^https:\/\/[^/]+$/.test(apiOrigin) || apiOrigin.includes("@"))) {
    throw new Error("API_ORIGIN must be an HTTPS origin without a path or trailing slash.");
}

/** @type {import('next').NextConfig} */
const config = {
    agentRules: false,
    poweredByHeader: false,
    async rewrites() {
        return { beforeFiles: apiOrigin ? [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }] : [] };
    },
};
export default config;
