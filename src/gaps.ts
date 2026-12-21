// Process-local, opt-in and anonymous. Never record question text or identity.
export class GapAnalytics {
  private total=0;
  private byPage=new Map<string,number>();
  record(pagePath: string) {
    this.total++;
    if (pagePath && (this.byPage.has(pagePath) || this.byPage.size<2000)) this.byPage.set(pagePath,(this.byPage.get(pagePath)??0)+1);
  }
  report(pages: {path:string;title:string}[]) {
    const contexts=pages.flatMap(page=>this.byPage.has(page.path)?[{path:page.path,title:page.title,count:this.byPage.get(page.path)!}]:[])
      .sort((a,b)=>b.count-a.count || a.path.localeCompare(b.path));
    return { no_source_requests:this.total, affected_pages:contexts.length, contexts:contexts.slice(0,20), persistence:'process-local' };
  }
}
