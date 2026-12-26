import Link from "next/link";
import { ArrowLeft, BookOpen, ChevronLeft } from "lucide-react";

import type { InformationContent } from "../model/information";

export default function InformationScreen({
  item,
}: {
  item: InformationContent;
}) {
  return (
    <div className="container page-space info-page">
      <div className="breadcrumb">
        <Link href="/">خانه</Link>
        <ChevronLeft size={14} />
        <span>{item.title}</span>
      </div>
      <div className="info-hero">
        <BookOpen size={33} />
        <h1>{item.title}</h1>
        <p>{item.intro}</p>
      </div>
      <div className="info-sections">
        {item.sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.text}</p>
          </section>
        ))}
      </div>
      <Link href="/products" className="button button-yellow">
        مشاهده محصولات <ArrowLeft size={17} />
      </Link>
    </div>
  );
}
