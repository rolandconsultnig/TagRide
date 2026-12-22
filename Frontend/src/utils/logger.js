export function logger(socket) {
  const { origin, pathname, search } = window.location;

  const paramsArray = Array.from(
    new URLSearchParams(search),
    ([key, value]) => ({ key, value })
  );

  const log = {
    url: `${origin}${pathname}`,
    path: pathname,
    timestamp: new Date().toISOString(),
  };
  
  if (paramsArray.length > 0)  {
    log.params = paramsArray;
  }

  socket.emit("log", log);
}
