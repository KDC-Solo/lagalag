/**
 * Which build is running. The service worker installs updates in the
 * background, so after a deploy a player can't otherwise tell whether the
 * page they're looking at is the new one; this line answers that.
 */
export function BuildInfo() {
  const built = new Date(__APP_BUILT_AT__);
  const when = Number.isNaN(built.getTime())
    ? ''
    : built.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <span className="build-info" title={`Built ${__APP_BUILT_AT__}`}>
      Lagalag {__APP_VERSION__} · build {__APP_COMMIT__}
      {when && <> · {when}</>}
    </span>
  );
}
