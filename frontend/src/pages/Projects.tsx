import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  FolderKanban,
  Plus,
  Sparkles,
} from "lucide-react";
import type { Project } from "@/lib/types";
import {
  githubishError,
  useCreateProject,
  useProjects,
  useSeedDemo,
  useUpdateProject,
} from "@/lib/hooks";
import { useSelectedProject } from "@/lib/project";
import { slugify } from "@/lib/utils";
import { formatCount } from "@/lib/format";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea, Label } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";

interface CreateForm {
  name: string;
  slug: string;
  description: string;
  platform: "web" | "android";
  package_name: string;
  app_version: string;
  target_url: string;
}

const INITIAL_FORM: CreateForm = {
  name: "",
  slug: "",
  description: "",
  platform: "web",
  package_name: "",
  app_version: "",
  target_url: "",
};

export function ProjectsPage() {
  useDocumentTitle("Projects");
  const { data: projects, isLoading, isError, error, refetch } = useProjects();
  const { setProjectId } = useSelectedProject();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Project | null>(null);
  const [form, setForm] = useState<CreateForm>(INITIAL_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const seed = useSeedDemo();
  const createProject = useCreateProject();
  const updateProject = useUpdateProject();

  const isArchiving = archiveTarget ? archiveTarget.archived : false;

  function openCreate() {
    setForm(INITIAL_FORM);
    setSlugTouched(false);
    setFormError(null);
    setCreateOpen(true);
  }

  async function handleSeed() {
    try {
      const project = await seed.mutateAsync();
      const created = project as Project;
      if (created?.id) {
        setProjectId(created.id);
        navigate(`/projects/${created.id}`);
      }
    } catch {
      // error rendered via seed.error below
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!form.name.trim()) {
      setFormError("A project name is required.");
      return;
    }
    if (!form.slug.trim()) {
      setFormError("A project slug is required.");
      return;
    }
    try {
      const project = (await createProject.mutateAsync({
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description.trim(),
        platform: form.platform,
        package_name:
          form.platform === "android" ? form.package_name.trim() || null : null,
        app_version: form.app_version.trim(),
        target_url: form.target_url.trim(),
      })) as Project;
      setCreateOpen(false);
      if (project?.id) {
        setProjectId(project.id);
        navigate(`/projects/${project.id}`);
      }
    } catch (err) {
      setFormError(githubishError(err));
    }
  }

  async function handleArchive() {
    if (!archiveTarget) return;
    try {
      await updateProject.mutateAsync({
        id: archiveTarget.id,
        body: { archived: !archiveTarget.archived },
      });
      setArchiveTarget(null);
    } catch {
      // error shown within dialog
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        description="Each project scopes its requirements, generated tests, exploration evidence, runs, and defects."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleSeed}
              loading={seed.isPending}
              title="Create a demo project through POST /demo/seed"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Seed demo project
            </Button>
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New project
            </Button>
          </>
        }
      />

      {seed.isError ? <InlineError message={githubishError(seed.error)} /> : null}

      <Card>
        {isLoading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : isError ? (
          <ErrorState
            className="border-0 bg-transparent"
            title="Could not load projects"
            message={githubishError(error)}
            onRetry={() => void refetch()}
          />
        ) : !projects?.length ? (
          <div className="p-4">
            <EmptyState
              icon={<FolderKanban className="h-4 w-4" />}
              title="No projects yet"
              description="Create a project to point TestPilot at your app, or seed the demo project to explore the dashboard with realistic QA data."
              action={
                <>
                  <Button variant="primary" size="sm" onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Create project
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleSeed}
                    loading={seed.isPending}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Seed demo project
                  </Button>
                </>
              }
            />
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH>Project</TH>
                <TH>Platform</TH>
                <TH>Version</TH>
                <TH className="text-right">Requirements</TH>
                <TH className="text-right">Tests</TH>
                <TH className="text-right">Defects</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {projects.map((project) => (
                <TR key={project.id} className="hover:bg-surface-2/50">
                  <TD>
                    <Link
                      to={`/projects/${project.id}`}
                      onClick={() => setProjectId(project.id)}
                      className="group flex max-w-[340px] items-start gap-2"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-muted">
                        <FolderKanban className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 font-medium text-fg group-hover:text-accent">
                          {project.name}
                          <ArrowUpRight
                            className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="block truncate font-mono text-2xs text-muted">
                          {project.slug}
                        </span>
                      </span>
                    </Link>
                  </TD>
                  <TD>
                    <Badge variant="outline" className="font-mono">
                      {project.platform}
                    </Badge>
                  </TD>
                  <TD className="tabular text-xs text-muted">
                    {project.app_version || "—"}
                  </TD>
                  <TD className="text-right tabular text-xs">
                    {formatCount(project.counts?.requirements)}
                  </TD>
                  <TD className="text-right tabular text-xs">
                    {formatCount(project.counts?.tests)}
                  </TD>
                  <TD className="text-right tabular text-xs">
                    {formatCount(project.counts?.defects)}
                  </TD>
                  <TD>
                    {project.archived ? (
                      <StatusBadge status="archived" />
                    ) : (
                      <StatusBadge status="active" />
                    )}
                  </TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-1">
                      <Link
                        to={`/projects/${project.id}`}
                        onClick={() => setProjectId(project.id)}
                        className="inline-flex h-7 items-center rounded-md border border-line px-2 text-2xs font-medium text-muted hover:bg-surface-2 hover:text-fg"
                      >
                        Open
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={
                          project.archived
                            ? `Unarchive ${project.name}`
                            : `Archive ${project.name}`
                        }
                        onClick={() => setArchiveTarget(project)}
                      >
                        {project.archived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create project"
        description="Projects group everything TestPilot generates and executes for one app."
        widthClass="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="create-project-form"
              loading={createProject.isPending}
            >
              Create project
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={handleCreate} className="space-y-3.5">
          {formError ? <InlineError message={formError} /> : null}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label="Name"
              required
              value={form.name}
              placeholder="Acme Storefront"
              onChange={(event) => {
                const name = event.target.value;
                setForm((current) => ({
                  ...current,
                  name,
                  slug: slugTouched ? current.slug : slugify(name),
                }));
              }}
            />
            <Input
              label="Slug"
              required
              value={form.slug}
              placeholder="acme-storefront"
              className="font-mono"
              onChange={(event) => {
                setSlugTouched(true);
                setForm((current) => ({ ...current, slug: event.target.value }));
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              id="project-description"
              value={form.description}
              placeholder="What does this app do, and what is in scope for QA?"
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Select
              label="Platform"
              value={form.platform}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  platform: event.target.value as "web" | "android",
                }))
              }
              options={[
                { value: "web", label: "Web" },
                { value: "android", label: "Android" },
              ]}
            />
            <Input
              label="App version"
              value={form.app_version}
              placeholder="1.0.0"
              onChange={(event) =>
                setForm((current) => ({ ...current, app_version: event.target.value }))
              }
            />
          </div>
          <Input
            label="Target URL"
            value={form.target_url}
            placeholder="http://127.0.0.1:8000/demo/"
            hint={form.platform === "android" ? "Used for exploration and web fallback." : undefined}
            onChange={(event) =>
              setForm((current) => ({ ...current, target_url: event.target.value }))
            }
          />
          {form.platform === "android" ? (
            <Input
              label="Package name"
              value={form.package_name}
              placeholder="com.example.app"
              className="font-mono"
              onChange={(event) =>
                setForm((current) => ({ ...current, package_name: event.target.value }))
              }
            />
          ) : null}
        </form>
      </Dialog>

      <Dialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title={isArchiving ? "Archive project" : "Restore project"}
        description={
          isArchiving
            ? `“${archiveTarget?.name ?? ""}” will be marked archived. Its history stays intact and it can be restored at any time.`
            : `“${archiveTarget?.name ?? ""}” will return to the active project list.`
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={isArchiving ? "danger" : "primary"}
              onClick={handleArchive}
              loading={updateProject.isPending}
            >
              {isArchiving ? "Archive project" : "Restore project"}
            </Button>
          </>
        }
      >
        {updateProject.isError ? (
          <InlineError message={githubishError(updateProject.error)} />
        ) : (
          <p className="text-sm leading-6 text-muted">
            This changes project metadata only. Runs, evidence, and defects are never
            deleted from the frontend.
          </p>
        )}
      </Dialog>
    </div>
  );
}
