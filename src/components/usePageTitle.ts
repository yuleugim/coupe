import { useEffect } from "react";

// The build puts the right title in each page's file. This keeps it right while
// moving between pages, which doesn't load a new file.
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
