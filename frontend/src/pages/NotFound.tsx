import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState
        className="w-full max-w-lg"
        icon={<Compass className="h-4 w-4" />}
        title="Page not found"
        description="This route does not exist. The sidebar has every workspace and project section."
        action={
          <Link
            to="/"
            className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90"
          >
            Back to overview
          </Link>
        }
      />
    </div>
  );
}
