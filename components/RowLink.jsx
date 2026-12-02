"use client";

import { useRouter } from "next/navigation";

export default function RowLink({ href, children, ...rest }) {
  const router = useRouter();
  return (
    <tr
      onClick={(event) => {
        if (event.target.closest("a, button")) return;
        router.push(href);
      }}
      style={{ cursor: "pointer" }}
      {...rest}
    >
      {children}
    </tr>
  );
}
