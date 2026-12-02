'use client'

import type { SignatureTemplate } from '@/lib/signature-data'
import { TEMPLATE_INFO, templateIds } from '@/lib/signature-data'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const templateAccents = ['#2563eb', '#111827', '#14b8a6', '#e11d48', '#7c3aed', '#0891b2']

export function TemplateGallery({
  selectedTemplate,
  onSelectTemplate,
}: {
  selectedTemplate: SignatureTemplate
  onSelectTemplate: (template: SignatureTemplate) => void
}) {
  return (
    <section>
      <div className="mb-5">
        <h2 className="text-xl font-semibold">Choose a template</h2>
        <p className="text-sm text-muted-foreground">Every option changes the live structure and exported HTML.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {templateIds.map((id, index) => {
          const info = TEMPLATE_INFO[id]
          const selected = selectedTemplate === id
          return (
            <Card key={id} className={`overflow-hidden transition-all ${selected ? 'border-primary ring-2 ring-primary/20' : 'hover:border-primary/50'}`}>
              <div className="h-24 bg-muted/50 p-3" style={{ borderLeft: `6px solid ${templateAccents[index]}` }} aria-hidden="true">
                {id === 'dual-image' ? (
                  <div className="flex h-full items-center justify-between gap-2">
                    <span className="size-9 shrink-0 rounded-full border-2 border-primary/60 bg-background" />
                    <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 border-x border-border px-2">
                      <span className="h-2 w-20 max-w-full rounded bg-foreground/80" />
                      <span className="h-1.5 w-14 max-w-full rounded bg-foreground/30" />
                      <span className="h-1.5 w-16 max-w-full rounded bg-primary/50" />
                    </div>
                    <span className="h-9 w-12 shrink-0 rounded border border-foreground/20 bg-background" />
                  </div>
                ) : id === 'brand-banner' ? (
                  <div className="flex h-full flex-col justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-7 shrink-0 rounded-full border border-primary/40 bg-background" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 border-l-2 border-primary/60 pl-2">
                        <span className="h-2 w-20 max-w-full rounded bg-foreground/80" />
                        <span className="h-1.5 w-14 max-w-full rounded bg-foreground/30" />
                      </div>
                      <span className="h-7 w-10 shrink-0 rounded border border-foreground/20 bg-background" />
                    </div>
                    <span className="h-7 w-full rounded-sm border border-foreground/10 bg-gradient-to-r from-foreground/20 via-primary/35 to-muted-foreground/20" />
                  </div>
                ) : (
                  <>
                    <div className="h-2 w-24 rounded bg-foreground/80" />
                    <div className="mt-2 h-2 w-16 rounded bg-foreground/30" />
                    <div className="mt-3 flex gap-1"><span className="h-1.5 w-8 rounded bg-primary/60" /><span className="h-1.5 w-5 rounded bg-muted-foreground/30" /></div>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 p-3">
                <div>
                  <h3 className="text-sm font-medium">{info.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{info.description}</p>
                </div>
                <Button
                  size="sm"
                  variant={selected ? 'default' : 'outline'}
                  aria-label={selected ? `${info.name} selected` : `Use ${info.name} template`}
                  onClick={() => onSelectTemplate(id)}
                >
                  {selected ? 'Selected' : 'Use Template'}
                </Button>
              </div>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
