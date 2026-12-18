import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as React from 'react';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';

/**
 * With `idPrefix`, the parts get stable ids instead of generated ones: `<prefix>-tabs`, `<prefix>-tablist`,
 * `<prefix>-tab-<value>` and `<prefix>-panel-<value>`. The trigger and its panel still refer to each other.
 */
const TabsIdContext = React.createContext<string | undefined>(undefined);

function Tabs({ className, idPrefix, ...props }: React.ComponentProps<typeof TabsPrimitive.Root> & { idPrefix?: string }) {
  return (
    <TabsIdContext.Provider value={idPrefix}>
      <TabsPrimitive.Root data-slot="tabs" id={idPrefix ? domId(idPrefix, 'tabs') : undefined} className={cn('flex flex-col gap-3', className)} {...props} />
    </TabsIdContext.Provider>
  );
}
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const prefix = React.useContext(TabsIdContext);
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      id={prefix ? domId(prefix, 'tablist') : undefined}
      className={cn('inline-flex h-9 w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground', className)}
      {...props}
    />
  );
}
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const prefix = React.useContext(TabsIdContext);
  const ids = prefix ? { id: domId(prefix, 'tab', props.value), 'aria-controls': domId(prefix, 'panel', props.value) } : {};
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      {...ids}
      className={cn(
        'inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors duration-150 hover:text-foreground disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs [&_svg]:size-3.5',
        className,
      )}
      {...props}
    />
  );
}
function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const prefix = React.useContext(TabsIdContext);
  const ids = prefix ? { id: domId(prefix, 'panel', props.value), 'aria-labelledby': domId(prefix, 'tab', props.value) } : {};
  return <TabsPrimitive.Content data-slot="tabs-content" {...ids} className={cn('outline-none', className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
