FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y unzip && rm -rf /var/lib/apt/lists/*
COPY mayar-app.jpg /app/z.zip
RUN mkdir -p /tmp/x && unzip -o -q /app/z.zip -d /tmp/x
RUN D=$(find /tmp/x -maxdepth 6 -name package.json -not -path '*/node_modules/*' | head -1 | xargs -r dirname) && cp -a "$D/." /app/ && rm -rf /tmp/x /app/z.zip
RUN if [ -f /app/src/hooks/useAuth.txt ]; then mv /app/src/hooks/useAuth.txt /app/src/hooks/useAuth.ts; fi
RUN cat > /app/api/lib/storage.ts << 'EOF'
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export class StorageError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "StorageError";
  }
}

function getClient(): { client: S3Client; bucket: string } {
  const endpoint = process.env.S3_ENDPOINT;
  const region = process.env.S3_REGION || "auto";
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new StorageError("STORAGE_NOT_PROVISIONED", "إعدادات التخزين السحابي غير مكتملة");
  }
  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  return { client, bucket };
}

class Storage {
  async uploadFile(input: any): Promise<{ key: string; fileName: string; contentType: string; size: number }> {
    const { client, bucket } = getClient();
    const rawBytes = input?.fileContent ?? input?.bytes ?? input?.content ?? input?.data;
    const bytes: Uint8Array = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
    const fileName: string = String(input?.fileName ?? input?.name ?? input?.key ?? "file").replace(/^\/+/, "");
    const contentType: string = String(input?.contentType ?? input?.type ?? "application/octet-stream");
    try {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: fileName, Body: bytes, ContentType: contentType }));
    } catch (err: any) {
      throw new StorageError("STORAGE_UPSTREAM_ERROR", err?.message || "فشل رفع الصورة");
    }
    return { key: fileName, fileName, contentType, size: bytes.byteLength };
  }

  async getPresignedUrl(input: { key: string; expiresIn?: number } | string): Promise<{ url: string }> {
    const { client, bucket } = getClient();
    const key = typeof input === "string" ? input : input.key;
    const expiresIn = typeof input === "string" ? 3600 : (input.expiresIn ?? 3600);
    if (!key) throw new StorageError("STORAGE_INVALID_INPUT", "مفتاح الصورة مطلوب");
    try {
      const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
      return { url };
    } catch (err: any) {
      throw new StorageError("STORAGE_UPSTREAM_ERROR", err?.message || "فشل توليد رابط الصورة");
    }
  }
}

let _instance: Storage | undefined;
export const storage: Storage = new Proxy({} as Storage, {
  get(_target, prop) {
    _instance ??= new Storage();
    const value = (_instance as any)[prop];
    return typeof value === "function" ? value.bind(_instance) : value;
  },
});
EOF
RUN npm install --include=dev --legacy-peer-deps
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD npx drizzle-kit migrate || true; npx -y tsx db/seed.ts || true; npm start

