const envOrigins = (process.env.CLIENT || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const isLocalOrigin = (origin: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

const corsConfig = {
    origin: (
        origin: string | undefined,
        callback: (error: Error | null, allow?: boolean) => void
    ) => {
        // Allow non-browser requests (no Origin), the configured CLIENT origin(s),
        // and any localhost origin (local development on any port).
        if (!origin || envOrigins.includes(origin) || isLocalOrigin(origin)) {
            callback(null, true);
            return;
        }

        callback(null, false);
    },
    credentials: true,
};

export default corsConfig;
