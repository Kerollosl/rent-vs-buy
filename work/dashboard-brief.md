# Interface brief

- Question: should I rent or buy, and what would change that?
- First screen: the winner in a few words on a full-width block (blue for buying, orange for renting), the dollar lead, both totals as bars, and the length-of-stay chart with its slider.
- One control for time. The stay slider, the chart marker and every total share the same year.
- Four numbers stay visible: price, down payment, mortgage rate, rent. All other assumptions are grouped under Fine-tune.
- Blue always means buying and orange always means renting, with a text label beside each. Both pairs pass color-blindness and contrast checks in light and dark.
- Plain words, no term without its meaning, 44px touch targets, no sideways scrolling at 360px.
- Constraint: React, TypeScript and Vite; data stays in the browser; the calculation engine is separate from the page.
