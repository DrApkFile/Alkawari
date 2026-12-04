import { ChevronRight } from "lucide-react";
import { NAV_ITEMS, type NavItem } from "./links.ts";

const ITEM = "cursor-pointer hover:opacity-70 transition-opacity flex items-center gap-1 group";

function Dropdown({ item }: { readonly item: NavItem }) {
  return (
    <div data-menu className="absolute left-1/2 -translate-x-1/2 top-full pt-3 hidden group-hover/item:block group-focus-within/item:block">
      <ul aria-label={item.label} className="min-w-[160px] p-2 rounded-[1.2rem] bg-white/80 backdrop-blur-md border border-white/20 flex flex-col">
        {item.menu.map((link) => (
          <li key={link.label}>
            <a href={link.href} className="block whitespace-nowrap px-3 py-2 rounded-full text-[rgba(30,50,90,0.9)] hover:bg-white/60 transition-colors">
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Item({ item }: { readonly item: NavItem }) {
  const hasDropdown = item.menu.length > 0;
  return (
    <li className={`${ITEM} group/item relative has-[[data-menu]]:opacity-100!`}>
      <a href={item.href} className={hasDropdown ? "flex items-center gap-1 hover:opacity-70 transition-opacity" : "flex items-center gap-1"}>
        {item.label}
        {hasDropdown && <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden />}
      </a>
      {hasDropdown && <Dropdown item={item} />}
    </li>
  );
}

export function NavMenu() {
  return (
    <ul className="hidden md:flex items-center gap-8 text-[rgb(45,45,45)] font-normal text-sm">
      {NAV_ITEMS.map((item) => <Item key={item.label} item={item} />)}
    </ul>
  );
}
