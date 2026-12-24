import "../album.css";
import { versionedPage } from "@/lib/versioned-page";
import { albumWall } from "@/components/album-layout";
import { AlbumPager, AlbumReturn } from "@/components/album-pager";
import { PhotoWall } from "@/components/album-photo";
import { RichDocumentBody } from "@/components/rich-document";
import { detailRoute } from "@/lib/detail-route";
import { albumMeta } from "@/lib/album";
import { getSiteConfig } from "@/lib/site";

// Kept for a day at most and dropped when the published content changes; see src/lib/page-freshness.ts.
export const revalidate = 86399;

type Props = { params: Promise<{ slug: string }> };

const route = detailRoute("album", "相册");
export const generateMetadata = route.generateMetadata;

async function AlbumPage(props: Props) {
  const detail = await route.load(props);
  const { item, document, adjacent } = detail;
  const wall = albumWall(document);
  return (
    <div className="wrap">
      <nav className="crumbs album-crumbs" aria-label="面包屑">
        <AlbumReturn>相册</AlbumReturn><span aria-hidden="true">›</span><span aria-current="page">{item.title}</span>
      </nav>
      <header className="album-head">
        <h1>{item.title}</h1>
        <p>{albumMeta(item, getSiteConfig().timeZone)}</p>
        {item.summary ? <p className="album-head__summary">{item.summary}</p> : null}
      </header>
      <div className="album-body">
        <RichDocumentBody document={document} emptyText="这个相册还没有照片。" viewer="album" renderPhotos={photos => <PhotoWall photos={wall(photos)} />} />
      </div>
      <AlbumPager key={item.id} id={item.id} adjacent={adjacent} />
    </div>
  );
}

export default versionedPage(AlbumPage);
