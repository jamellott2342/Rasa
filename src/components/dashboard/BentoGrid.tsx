"use client";

import { useCallback, useState } from "react";
import { Responsive, useContainerWidth, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { ModuleView } from "@/lib/types";
import { ModuleCard } from "./ModuleCard";
import { updateModuleLayout } from "@/app/(app)/today/actions";

const BREAKPOINTS = { lg: 1024, md: 768, sm: 480, xs: 0 };
const COLS = { lg: 6, md: 4, sm: 2, xs: 1 };

export function BentoGrid({ modules }: { modules: ModuleView[] }) {
  const { width, containerRef, mounted } = useContainerWidth();
  const [items] = useState(modules);

  const layout: Layout = items.map((m) => ({
    i: m.id,
    x: m.x,
    y: m.y,
    w: m.w,
    h: m.h,
    minW: 2,
    minH: 2,
  }));
  const layouts = { lg: layout, md: layout, sm: layout, xs: layout };

  const persist = useCallback((newLayout: Layout) => {
    updateModuleLayout(newLayout.map((l) => ({ id: l.i, x: l.x, y: l.y, w: l.w, h: l.h })));
  }, []);

  return (
    <div ref={containerRef}>
      {mounted && (
        <Responsive
          layouts={layouts}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          margin={[16, 16]}
          width={width}
          rowHeight={110}
          dragConfig={{ handle: ".module-drag-handle" }}
          resizeConfig={{ handles: ["se"] }}
          onDragStop={(newLayout) => persist(newLayout)}
          onResizeStop={(newLayout) => persist(newLayout)}
        >
          {items.map((module) => (
            <div key={module.id}>
              <ModuleCard module={module} />
            </div>
          ))}
        </Responsive>
      )}
    </div>
  );
}
