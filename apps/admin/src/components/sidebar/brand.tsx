import Image from "next/image";
import Link from "next/link";

interface Props {
  siteName?: string;
  onNavigate?: () => void;
}

export const Brand = ({ siteName, onNavigate }: Props) => (
  <Link
    href="/posts"
    prefetch={false}
    className="workspace-brand"
    onClick={onNavigate}
  >
    <Image
      className="workspace-brand-logo"
      src="/logo/logo-full.png"
      alt="Letterpad"
      width={144}
      height={36}
    />
    {siteName && <span className="workspace-site-name">{siteName}</span>}
  </Link>
);
