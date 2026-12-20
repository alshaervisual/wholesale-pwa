"""UI-004 geometry check, called only against loaded loopback app routes."""
def toolbar(p, count=2, scoped=True):
    default=p.viewport_size
    try:
        for width in (320,390,960):
            if p.viewport_size['width']!=width:
                p.set_viewport_size({'width':width,'height':default['height']})
            stats=p.locator('.mp-report-toolbar').evaluate('''el=>{
              const actions=el.querySelector('.mp-report-toolbar-actions');
              const bounds=e=>{const {top,bottom,left,right,width,height}=e.getBoundingClientRect();return {top,bottom,left,right,width,height}};
              const css=getComputedStyle(actions),scope=el.querySelector(':scope > :not(.mp-report-toolbar-actions)');
              return {toolbar:bounds(el),actions:bounds(actions),scope:scope?bounds(scope):null,buttons:[...actions.children].map(bounds),border:parseFloat(css.borderTopWidth),padding:parseFloat(css.paddingBlockStart),rtl:css.direction==='rtl',overflow:document.documentElement.scrollWidth>innerWidth+1};
            }''')
            buttons=stats['buttons']; line=stats['actions']; box=stats['toolbar']; scope=stats['scope']; context=(p.url,width,stats)
            assert len(buttons)==count and bool(scope)==scoped and not stats['overflow'],context
            assert stats['border']==stats['padding']==0,context
            for button in buttons:
                assert button['height']>=44 and button['width']>=44 and button['left']>=box['left']-1 and button['right']<=box['right']+1,context
            if count==2:
                a,b=buttons
                assert abs(a['width']-b['width'])<=1 and abs(a['top']-b['top'])<=1,context
                assert (a['left']>=b['right']+5 if stats['rtl'] else b['left']>=a['right']+5),context
            if width<720:
                assert abs(line['width']-box['width'])<=1 and (not scope or scope['bottom']+5<line['top']),context
            elif scope:
                assert (line['right']+5<scope['left'] if stats['rtl'] else scope['right']+5<line['left']),context
                assert abs((line['top']+line['bottom'])-(scope['top']+scope['bottom']))<=2,context
    finally:
        if p.viewport_size!=default:
            p.set_viewport_size(default)
