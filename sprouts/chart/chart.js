function linearScale(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;

  return value => r0 + (value - d0) * (r1 - r0) / (d1 - d0);
}

function renderComponent(props) {
    const margin = props.margin;

    // First series only
    const data = props.series[0].data;
    const axis_x = props.axes.x;
    const axis_y = props.axes.y;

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
    <ul>${points.map((p) => `<li>x: ${p.x}, y: ${p.y}</li>`).join("")}</ul>
    <svg viewBox="0 0 ${props.width} ${props.height}" role="img" class"chart">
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
        </g>
        <!-- draw zones -->
        <!-- draw bands -->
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