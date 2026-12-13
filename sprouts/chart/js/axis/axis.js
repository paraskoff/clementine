const TICK_LEN = 4;
const LABEL_GAP = 3;
const TITLE_GAP = 4;    
const LABEL_H = 9; // (font size)
const TITLE_H = 10;

class Axis2 {
  // spec:     normalized AxisSpec { position, title, units, visible, ... }; configuration only (A1)
  // scale:    a scale that ALREADY has its pixel range (scale.withRange(...))
  // geometry: AXIS_GEOMETRY[spec.position]
  // plot:     layout.plot

    /**
     * @param {*} spec normalized AxisSpec
     * @param {*} scale a scale that ALREADY has its pixel range (scale.withRange(...))
     * @param {*} geometry AXIS_GEOMETRY[spec.position]
     * @param {*} plot layout.plot
     */
    constructor(spec, scale, geometry, plot) {
        this.spec = spec;
        this.scale = scale;
        this.g = geometry;
        this.plot = plot;
        Object.freeze(this);
    }

    get position() { 
        return this.spec.position; 
    }
    
    get visible()  { 
        return this.spec.visible !== false; 
    }

    // position -> {x, y}: §2, with plot and geometry already bound
    /**
     * @param {*} along 
     * @param {*} away 
     * @returns 
     */
    at(along, away) { 
        return at(this.plot, this.g, along, away); 
    }

    // distance from the axis line to the far edge of its title (§5); same number the layout used for the margin
     get extent() {
        return axisExtent(this.spec, this.scale, this.g); 
    }

    // each returns Element[]; [] when there is nothing to draw
    line() { 
        return this.visible ? [axisLine(this)]  : []; 
    }

    ticks() { 
        return this.visible ? axisTicks(this)   : []; 
    }
    
    title() { 
        return this.visible && this.spec.title ? [axisTitle(this)] : []; 
    }

    grid() {
        return this.spec.grid ? axisGrid(this) : [];
    }   // note: not gated by `visible` if you want grid without axis; decide once, here

    render() { 
        return [...this.line(), ...this.ticks(), ...this.title()]; 
    }
}
