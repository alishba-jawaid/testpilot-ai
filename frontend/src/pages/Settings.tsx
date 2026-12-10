import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  Cpu,
  KeyRound,
  Lock,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { githubishError, useProvider, useUpdateProvider } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import type { ProviderSettings } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/StatusBadge";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
import { Tooltip } from "@/components/ui/Tooltip";

interface FormState {
  name: string;
  kind: string;
  model: string;
  base_url: string;
  temperature: string;
  max_llm_calls: string;
  max_tokens: string;
  max_exploration_steps: string;
}

function toForm(settings: ProviderSettings): FormState {
  return {
    name: settings.name ?? "",
    kind: settings.kind ?? "",
    model: settings.model ?? "",
    base_url: settings.base_url ?? "",
    temperature: String(settings.temperature ?? ""),
    max_llm_calls: String(settings.budgets?.max_llm_calls ?? ""),
    max_tokens: String(settings.budgets?.max_tokens ?? ""),
    max_exploration_steps: String(settings.budgets?.max_exploration_steps ?? ""),
  };
}

function parseNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function SettingsPage() {
  useDocumentTitle("Settings");
  const query = useProvider();
  const mutation = useUpdateProvider();
  const [form, setForm] = useState<FormState | null>(null);
  const [initial, setInitial] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (query.data && !initial) {
      const next = toForm(query.data);
      setForm(next);
      setInitial(next);
    }
  }, [query.data, initial]);

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Settings" description="Loading provider configuration…" />
        <div className="grid gap-3 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-5">
        <PageHeader title="Settings" description="Provider, budgets, and release guardrails." />
        <ErrorState
          title="Could not load settings"
          message={githubishError(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const settings = query.data;
  const activeForm = form ?? toForm(settings);
  const dirty = initial ? JSON.stringify(activeForm) !== JSON.stringify(initial) : false;

  function update<K extends keyof FormState>(key: K, value: string) {
    setForm((current) => ({ ...(current ?? toForm(settings)), [key]: value }));
    setSaved(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const temperature = parseNumber(activeForm.temperature);
    const maxLlmCalls = parseNumber(activeForm.max_llm_calls);
    const maxTokens = parseNumber(activeForm.max_tokens);
    const maxExplorationSteps = parseNumber(activeForm.max_exploration_steps);

    if (!activeForm.name.trim()) {
      setError("Provider name is required.");
      return;
    }
    if (!activeForm.kind.trim()) {
      setError("Provider kind is required.");
      return;
    }
    if (!activeForm.model.trim()) {
      setError("Model is required.");
      return;
    }
    if (temperature === null || temperature < 0 || temperature > 2) {
      setError("Temperature must be a number between 0 and 2.");
      return;
    }
    for (const [label, value] of [
      ["Max LLM calls", maxLlmCalls],
      ["Max tokens", maxTokens],
      ["Max exploration steps", maxExplorationSteps],
    ] as const) {
      if (value === null || value < 0 || !Number.isInteger(value)) {
        setError(`${label} must be a non-negative whole number.`);
        return;
      }
    }

    try {
      const updated = await mutation.mutateAsync({
        name: activeForm.name.trim(),
        kind: activeForm.kind.trim(),
        model: activeForm.model.trim(),
        base_url: activeForm.base_url.trim() ? activeForm.base_url.trim() : null,
        temperature,
        budgets: {
          max_llm_calls: maxLlmCalls as number,
          max_tokens: maxTokens as number,
          max_exploration_steps: maxExplorationSteps as number,
        },
      });
      const next = toForm(
        updated && typeof updated === "object" && "name" in updated
          ? (updated as ProviderSettings)
          : settings,
      );
      setForm(next);
      setInitial(next);
      setSaved(true);
    } catch (err) {
      setError(githubishError(err));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Provider connection, generation budgets, and release guardrails. Keys stay in the server environment."
        meta={
          <span className="inline-flex items-center gap-1.5 text-2xs text-muted">
            <Lock className="h-3 w-3" aria-hidden="true" />
            This UI never accepts, stores, or displays API key values.
          </span>
        }
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="space-y-3 lg:col-span-2">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Provider
                </span>
              }
              description="Name, kind, model, and endpoint used for generation."
            />
            <CardBody className="space-y-3.5">
              {error ? <InlineError message={error} /> : null}
              {saved ? (
                <div
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft/50 px-3 py-2 text-xs text-success"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Provider settings saved. Key presence is unchanged and managed server-side.
                </div>
              ) : null}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input
                  label="Provider name"
                  value={activeForm.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder="OpenAI"
                  required
                />
                <Input
                  label="Kind"
                  value={activeForm.kind}
                  onChange={(event) => update("kind", event.target.value)}
                  placeholder="openai"
                  hint="Provider adapter identifier, e.g. openai, gemini, openrouter, mock."
                  required
                  className="font-mono"
                />
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input
                  label="Model"
                  value={activeForm.model}
                  onChange={(event) => update("model", event.target.value)}
                  placeholder="gpt-4o-mini"
                  required
                  className="font-mono"
                />
                <Input
                  label="Base URL"
                  value={activeForm.base_url}
                  onChange={(event) => update("base_url", event.target.value)}
                  placeholder="https://api.example.com/v1"
                  hint="Leave empty to use the provider default."
                  className="font-mono"
                />
              </div>
              <div className="max-w-[220px]">
                <Input
                  label="Temperature"
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={activeForm.temperature}
                  onChange={(event) => update("temperature", event.target.value)}
                  hint="0 to 2. Lower is more deterministic."
                  className="tabular"
                  required
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Generation budgets
                </span>
              }
              description="Hard limits applied by the backend to each workflow."
            />
            <CardBody className="grid gap-3.5 sm:grid-cols-3">
              <Input
                label="Max LLM calls"
                type="number"
                min={0}
                step={1}
                value={activeForm.max_llm_calls}
                onChange={(event) => update("max_llm_calls", event.target.value)}
                className="tabular"
                required
              />
              <Input
                label="Max tokens"
                type="number"
                min={0}
                step={1}
                value={activeForm.max_tokens}
                onChange={(event) => update("max_tokens", event.target.value)}
                className="tabular"
                required
              />
              <Input
                label="Max exploration steps"
                type="number"
                min={0}
                step={1}
                value={activeForm.max_exploration_steps}
                onChange={(event) => update("max_exploration_steps", event.target.value)}
                className="tabular"
                required
              />
            </CardBody>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                if (initial) {
                  setForm(initial);
                  setError(null);
                  setSaved(false);
                }
              }}
              disabled={!dirty || mutation.isPending}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={mutation.isPending}
              disabled={!dirty}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save settings
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  API key
                </span>
              }
              description="Status is inferred from server environment. The value is never exposed."
            />
            <CardBody>
              <div className="flex items-start gap-3">
                <span
                  className={
                    settings.has_key
                      ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-success/30 bg-success-soft text-success"
                      : "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/30 bg-warning-soft text-warning"
                  }
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium">
                    {settings.has_key ? "API key detected via environment" : "Not set"}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {settings.has_key
                      ? "The backend reports a key for this provider. TestPilot never renders or accepts the value here."
                      : "No key was detected. Configure it in the backend environment or provider settings file; do not paste secrets into this dashboard."}
                  </p>
                  <Badge
                    variant={settings.has_key ? "success" : "warning"}
                    className="mt-2"
                  >
                    {settings.has_key ? "Key present" : "Key missing"}
                  </Badge>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Release rules
                </span>
              }
              description="Read-only guardrails enforced by the backend."
            />
            <CardBody className="space-y-3 text-xs leading-5 text-muted">
              <div className="flex items-start gap-2">
                <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
                <p>
                  <span className="font-medium text-fg">Critical defects block release.</span>{" "}
                  Any confirmed critical defect makes readiness at best{" "}
                  <span className="font-medium text-danger">not ready</span>.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <SlidersHorizontal
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint"
                  aria-hidden="true"
                />
                <p>
                  Readiness can be <span className="font-medium text-success">ready</span>,{" "}
                  <span className="font-medium text-warning">at risk</span>, or{" "}
                  <span className="font-medium text-danger">not ready</span>. The backend supplies
                  the reasons shown on the overview.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
                <p>
                  This frontend does not compute or override release status, and never converts
                  missing evidence into a pass.
                </p>
              </div>
              <Tooltip content="Release gating is owned by the API; this page only explains it.">
                <span className="cursor-help border-b border-dotted border-faint text-2xs">
                  Why can’t I edit this?
                </span>
              </Tooltip>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
