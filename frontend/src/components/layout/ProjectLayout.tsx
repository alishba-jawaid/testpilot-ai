import { useEffect } from "react";
import { Outlet, useParams } from "react-router-dom";
import { useSelectedProject } from "@/lib/project";

/** Keeps the sidebar's global project selection in sync with the URL. */
export function ProjectLayout() {
  const { id } = useParams();
  const { setProjectId } = useSelectedProject();
  const numericId = Number(id);

  useEffect(() => {
    if (Number.isInteger(numericId) && numericId > 0) {
      setProjectId(numericId);
    }
  }, [numericId, setProjectId]);

  return <Outlet />;
}
