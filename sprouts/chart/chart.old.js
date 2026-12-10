class ChartOld {
    constructor() {
    }

    set title(title) {
        this.title = title;
    }
}

class ChartBuilder {
    constructor() {
        this.chart = new Chart({});
    }

    setTitle(title) {
        this.chart.title = title;
        return this;
    }

    setDimensions(width, height) {
        this.chart.height = height;
        this.chart.width = width;
    }

    setMargins(left = 1, right = 1, top = 1, bottom = 1) {
        this.chart.margins = {
            left: left,
            right: right,
            top: top,
            bottom: bottom
        };
    }

    build() {
        return this.chart;
    }
}


const chart = new ChartBuilder(props)
    .setTitle("Chart Demo")
    .setDimensions(360, 180)
    .setMargins()
    .build();

function linearScale(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;

  return value => r0 + (value - d0) * (r1 - r0) / (d1 - d0);
}

function adjustMargins(props) {
  // TODO: Calculate proper margin based on chart properties - currently set to 32
  return {
    bottom: props.axes?.bottom?.visible === true ? 32 : props.margin?.bottom ?? 1,
    left: props.axes?.left?.visible === true ? 42 : props.margin?.left ?? 1,
    right: props.axes?.right?.visible === true ? 32 : props.margin?.right ?? 1,
    top: props.axes?.top?.visible === true ? 32 :  props.margin?.top ?? 1
  }
}

function ticks(min, max, count = 5) {
  const step = (max - min) / count;
  return Array.from(
    { length: count + 1 },
    (_, i) => min + i * step
  );
}

function tickStep(range, count = 5) {
    const roughStep = range / count;
    const power = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const fraction = roughStep / power;
    const niceFraction = 
        fraction <= 1 ? 1 :
        fraction <= 2 ? 2 :
        fraction <= 5 ? 5 : 10;
    return niceFraction * power;
}

function niceTicks(min, max, count = 5) {
    const step = tickStep(max - min, count);
    const start = Math.ceil(min / step) * step;
    const end = Math.floor(max / step) * step;
    const ticks = [];

    for (let v = start; v <= end + step * 0.000001; v += step) {
        ticks.push(Number(v.toPrecision(12)));
    }

    return ticks;
}

function renderComponent(props) {
    const margin = adjustMargins(props);

    // First series only
    const data = props.series[0].data;
    const axis_x = props.axes.bottom || props.axes.top;
    const axis_y = props.axes.left || props.axes.right;

    const scaleX = linearScale(
        [0, data.length - 1],
        [margin.left, props.width - margin.right]
    );

    const scaleY = linearScale(
        [axis_y.min, axis_y.max],
        [props.height - margin.bottom, margin.top]
    );

    const points = data.map((d, i) => ({
        x: scaleX(i),
        y: scaleY(d.y),
        label: d.x,
        value: d.y
    }));

    return `
    <ul>${axis_y.bands.map(t => `<li>t: ${t.range[1]-t.range[0]} - ${scaleY(t.range[1]-t.range[0])} / ${scaleY(t.range[0]) - scaleY(t.range[1])}, y: ${t.range[1]} / ${scaleY(t.range[1])}</li>`).join("")}</ul>
    <svg viewBox="0 0 ${props.width} ${props.height}" role="img" class"chart">
        <rect class="cl-chart" width=${props.width} height=${props.height} x="0" y="0" />
        <rect class="cl-chart-plot" width=${props.width - margin.left - margin.right} 
                                    height=${props.height - margin.top - margin.bottom} 
                                    x=${margin.left} 
                                    y=${margin.top} />
        <!-- draw zones -->
        <g>${axis_x.zones.map(z => {
                const zone = `<rect class="cl-chart-zone" width=${scaleX(z.range[1]) - scaleX(z.range[0])} 
                                                    height=${props.height - margin.bottom - margin.top}
                                                    x=${scaleX(z.range[0])} 
                                                    y=${margin.top} style="${z.style}"/>`;
                const zoneLabel = z.label 
                    ? `<text class="cl-chart-axis-tick-label" x=${scaleX(z.range[0]) + 50} y=${margin.top + 10}>${z.label}</text>`
                    : "";
                return `${zone}${zoneLabel}`
            }).join("")
        }</g>
        <!-- draw bands -->
        <g>${axis_y.bands.map(b =>
                `<rect class="cl-chart-band" width=${props.width - margin.left - margin.right} 
                                             height=${scaleY(b.range[0]) - scaleY(b.range[1])} 
                                             x=${margin.left} 
                                             y=${scaleY(b.range[1])} />`
            ).join("")
        }</g>

        <!-- draw axes -->
        <g>
            <!-- draw X-axis -->
            <line x1=${margin.left} 
                  y1=${props.height - margin.bottom} 
                  x2=${props.width - margin.right} 
                  y2=${props.height - margin.bottom}
                  stroke="black"
                  stroke-width="1"
                  />
        
            <!-- draw Y-axis -->
            <line x1=${margin.left} 
                  y1=${margin.top} 
                  x2=${margin.left} 
                  y2=${props.height - margin.bottom}
                  stroke="black"
                  stroke-width="1"
                  />
            ${ticks(0, props.series[0].data[data.length - 1].y, props.series[0].data.length).map(t => {
                const gridLine = props.options?.grid?.y === true
                    ? `<line class="cl-chart-gridline" x1=${margin.left} y1=${scaleY(t)} x2=${props.width - margin.right} y2=${scaleY(t)} />`
                    : "";
                return `${gridLine}
                  <line class="cl-chart-axis-tick" x1=${margin.left - 3} y1=${scaleY(t)} x2=${margin.left} y2=${scaleY(t)} />
                  <text class="cl-chart-axis-tick-label" x=${margin.left - 20} y=${scaleY(t)}>${t}</text>
            `}).join("")}
        </g>

        <!-- draw levels -->
        <g>${
        axis_y.levels.map((l) => {
            const y = scaleY(l.at);
            el = [
                `<line x1=0 y1=${y} x2=${scaleX(data.length - 1)} y2=${y} stroke="gray" stroke-dasharray="5 5"/>`
            ];
            return el;
        }).join("")
        }</g>

        <!-- draw data points -->
        <g>${
            points.map((p) => `<circle cx=${p.x} cy=${p.y} r="2" fill="steelblue" />`).join("")
        }</g>

        <!-- draw path -->
        <g><path d="${
            points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")
        }" fill="none" stroke="steelblue" stroke-width="1.5"/></g>
    </svg>
    `;
}