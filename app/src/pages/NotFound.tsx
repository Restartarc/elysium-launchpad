import { Link } from "react-router-dom";
import { Headline } from "../components/Frame";

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-[720px] place-content-center px-6 text-center">
      <span className="label">404</span>
      <Headline lead="Nothing here." rest="Not even a sale." className="mt-3 text-[40px] leading-tight" />
      <Link to="/app" className="btn-brand press mx-auto mt-8 inline-flex h-11 items-center rounded-full px-5 text-[14px] font-medium">Back to launches</Link>
    </div>
  );
}
