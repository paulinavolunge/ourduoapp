import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-paper p-6">
      <div className="card-tactile rounded-3xl p-8 text-center max-w-sm w-full">
        <p className="font-display text-6xl font-extrabold text-primary mb-2">404</p>
        <h1 className="font-display text-2xl font-bold mb-2">Page not found</h1>
        <p className="text-sm text-muted-foreground mb-6">
          That room doesn&apos;t exist, but your crew is waiting on the main table.
        </p>
        <Link
          to="/"
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-foreground px-6 text-sm font-bold text-background btn-tactile-dark"
        >
          Back to SyncUp
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
