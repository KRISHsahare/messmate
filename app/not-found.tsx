import Link from "next/link";
import { BowlMark } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="bg-warm-wash flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <BowlMark size={56} />
      <h1 className="mt-6 font-display text-4xl font-extrabold">
        This plate is empty
      </h1>
      <p className="mt-2 max-w-md text-cocoa-500">
        The page you were looking for is not on today&apos;s menu. Try the mess
        directory or head back to your dashboard.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary">
          Back home
        </Link>
        <Link href="/messes" className="btn btn-secondary">
          Browse messes
        </Link>
      </div>
    </div>
  );
}
