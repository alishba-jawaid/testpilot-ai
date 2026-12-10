import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MetricCard } from "@/components/MetricCard";

describe("StatusBadge", () => {
  it("labels passed_after_retry without exposing the raw enum", () => {
    render(<StatusBadge status="passed_after_retry" />);
    expect(screen.getByText("Passed after retry")).toBeInTheDocument();
    expect(screen.queryByText("passed_after_retry")).not.toBeInTheDocument();
  });

  it("renders an em dash for a missing status", () => {
    render(<StatusBadge status={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("MetricCard", () => {
  it("shows an em dash and the empty-state explanation when precision is null", () => {
    render(
      <MetricCard
        label="Precision"
        value={null}
        format="rate"
        footer="No reports adjudicated yet"
        nullReason="No reports adjudicated yet — precision needs reviewed defect reports."
      />,
    );

    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("No reports adjudicated yet")).toBeInTheDocument();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(
        "Not available: No reports adjudicated yet — precision needs reviewed defect reports.",
      ),
    ).toBeInTheDocument();
  });

  it("formats a provided rate", () => {
    render(<MetricCard label="Pass rate" value={0.876} format="rate" />);
    expect(screen.getByText("87.6%")).toBeInTheDocument();
  });
});
