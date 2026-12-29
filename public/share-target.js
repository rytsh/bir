// Loaded by the service worker. Receives files and text shared from other apps
// and keeps them until the /open/ page picks them up.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || !/^\/open\/?$/.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        await caches.delete("shared-items");
        const cache = await caches.open("shared-items");
        const files = form.getAll("files").filter((item) => item instanceof File);
        await Promise.all(
          files.map((file, index) =>
            cache.put(
              `/open/shared/${index}`,
              new Response(file, { headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) } }),
            ),
          ),
        );
        const text = [...new Set(["title", "text", "url"].map((key) => form.get(key)).filter((value) => typeof value === "string" && value))];
        // A title next to files or a link only repeats what is shared.
        if (text.length > 1 && text[0] === form.get("title")) text.shift();
        await cache.put("/open/shared/text", new Response(text.join("\n")));
        return Response.redirect("/open/?shared=1", 303);
      } catch {
        return Response.redirect("/open/?shared=failed", 303);
      }
    })(),
  );
});
