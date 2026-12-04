import { ArrowLeft, Search, SearchX } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Frame } from "../components/Frame";

/** 404 in the framed style: one box, an icon tile, what happened in plain words, a way back. */
export default function NotFound({ site = false }: { site?: boolean }) {
  const { pathname } = useLocation();
  useEffect(() => { document.title = "Not found · Par"; }, []);
  const coin = pathname.startsWith("/app/t/");
  return (
    <div className="grid min-h-[78svh] place-items-center px-4 py-16">
      <Frame className="rise w-full max-w-[520px] bg-bg/80 px-6 py-10 text-center backdrop-blur-sm sm:px-12 sm:py-12">
        <span className="mx-auto grid size-14 place-items-center border border-line-strong bg-surface text-muted"><SearchX className="size-6" /></span>
        <span className="label mt-6 block">Error 404</span>
        <h1 className="mt-2 text-[28px] tracking-[-0.03em] sm:text-[32px]">{coin ? "No launch at this address" : "Nothing at this address"}</h1>
        <p className="mx-auto mt-4 max-w-[380px] text-[15px] leading-relaxed text-muted">
          {coin
            ? "Par has no launch with that contract on this network. It may be on another network, or the link may be cut short."
            : "The page you followed doesn't exist, or it moved. Your coins and commitments are on-chain, so nothing of yours went with it."}
        </p>
        <p className="mx-auto mt-4 max-w-full truncate font-mono text-[12px] text-muted-2">{pathname}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to={site ? "/" : "/app"} className="press inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-[14.5px] font-medium text-bg hover:bg-white">
            <ArrowLeft className="size-4" />{site ? "Back home" : "Back to launches"}
          </Link>
          {!site && (
            <button onClick={() => window.dispatchEvent(new Event("par:search"))}
              className="press inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[14.5px] text-fg hover:border-fg/40">
              <Search className="size-4" />Search launches
            </button>
          )}
        </div>
      </Frame>
    </div>
  );
}
