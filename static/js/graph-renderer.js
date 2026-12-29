(function (root) {
    "use strict";

    const NS = "http://www.w3.org/2000/svg";

    const NODE_WIDTH = 230;
    const NODE_HEIGHT = 88;
    const ROW_GAP = 42;
    const COLUMN_GAP = 120;
    const PADDING = 40;

    function svgElement(tag, attributes = {}, text = null) {
        const element = document.createElementNS(NS, tag);

        Object.entries(attributes).forEach(([key, value]) => {
            element.setAttribute(key, String(value));
        });

        if (text !== null) {
            element.textContent = text;
        }

        return element;
    }

    function layoutGraph(graph) {
        const columns = [
            graph.nodes.filter(node => node.type === "document"),
            graph.nodes.filter(node => node.type === "obligation"),
            graph.nodes.filter(node => node.type === "unresolved")
        ];

        const positions = new Map();
        const maxRows = Math.max(1, ...columns.map(col => col.length));

        const height =
            PADDING * 2 +
            maxRows * NODE_HEIGHT +
            (maxRows - 1) * ROW_GAP;

        let columnIndex = 0;

        columns.forEach(nodes => {
            if (!nodes.length) return;

            const columnHeight =
                nodes.length * NODE_HEIGHT +
                (nodes.length - 1) * ROW_GAP;

            nodes.forEach((node, index) => {
                positions.set(node.id, {
                    x: PADDING +
                        columnIndex * (NODE_WIDTH + COLUMN_GAP),
                    y: (height - columnHeight) / 2 +
                        index * (NODE_HEIGHT + ROW_GAP),
                    width: NODE_WIDTH,
                    height: NODE_HEIGHT
                });
            });

            columnIndex += 1;
        });

        const width =
            PADDING * 2 +
            Math.max(1, columnIndex) * NODE_WIDTH +
            Math.max(0, columnIndex - 1) * COLUMN_GAP +
            65;

        return { positions, width, height };
    }

    function nodeStyle(node) {
        if (node.type === "document") {
            return {
                fill: "#234b3c",
                stroke: "#234b3c",
                text: "#ffffff",
                secondary: "#d6e8db",
                label: node.missing
                    ? "Source unavailable"
                    : "Source document"
            };
        }

        if (node.type === "unresolved") {
            return {
                fill: "#edf0f2",
                stroke: "#89919c",
                text: "#48535e",
                secondary: "#66717d",
                label: "Unresolved dependency"
            };
        }

        if (node.status === "completed") {
            return {
                fill: "#e1eee2",
                stroke: "#39845d",
                text: "#285e43",
                secondary: "#41694d",
                label: "Completed"
            };
        }

        if (node.status === "cancelled") {
            return {
                fill: "#eceeed",
                stroke: "#929a95",
                text: "#535d57",
                secondary: "#68736c",
                label: "Cancelled"
            };
        }

        if (node.blocked) {
            return {
                fill: "#f8edcf",
                stroke: "#b38b43",
                text: "#755923",
                secondary: "#8b713a",
                label: "Blocked"
            };
        }

        const urgency = node.planning_urgency || node.urgency;

        if (["overdue", "due_today", "due_soon"].includes(urgency)) {
            return {
                fill: "#f7e2dc",
                stroke: "#b65a50",
                text: "#934b40",
                secondary: "#934b40",
                label: urgency.replaceAll("_", " ")
            };
        }

        return {
            fill: "#edf3e9",
            stroke: "#819d8a",
            text: "#234b3c",
            secondary: "#527461",
            label: node.status === "in_progress"
                ? "In progress"
                : "Ready"
        };
    }

    function wrapLabel(value, maxLength = 27) {
        const words = String(value || "Untitled")
            .trim()
            .split(/\s+/);

        const lines = [];
        let line = "";

        words.forEach(word => {
            if (line && (line + " " + word).length > maxLength) {
                lines.push(line);
                line = word;
            } else {
                line = line ? line + " " + word : word;
            }
        });

        if (line) lines.push(line);

        const visible = lines.slice(0, 2).map(text =>
            text.length > maxLength
                ? text.slice(0, maxLength - 1) + "…"
                : text
        );

        if (lines.length > 2) {
            visible[1] =
                visible[1].slice(0, maxLength - 1) + "…";
        }

        return visible;
    }

    function drawNode(node, position) {
        const style = nodeStyle(node);

        const group = svgElement("g", {
            class: "graph-node",
            "data-node-id": node.id,
            role: "button",
            tabindex: 0,
            "aria-label": node.label,
            "aria-pressed": "false",
            transform: `translate(${position.x},${position.y})`
        });

        group.appendChild(svgElement("title", {},
            `${node.label} — ${style.label}`
        ));

        group.appendChild(svgElement("rect", {
            width: NODE_WIDTH,
            height: NODE_HEIGHT,
            rx: 12,
            fill: style.fill,
            stroke: style.stroke,
            "stroke-width": 1.4
        }));

        const lines = wrapLabel(node.label);

        lines.forEach((line, index) => {
            group.appendChild(svgElement("text", {
                x: 15,
                y: 25 + index * 17,
                fill: style.text,
                "font-size": 13,
                "font-weight": 600
            }, line));
        });

        group.appendChild(svgElement("text", {
            x: 15,
            y: 70,
            fill: style.secondary,
            "font-size": 11
        }, style.label));

        return group;
    }

    function edgeStyle(edge) {
        if (edge.type === "source") {
            return { color: "#78998a", dash: "", key: "source" };
        }

        if (edge.state === "satisfied") {
            return { color: "#39845d", dash: "", key: "satisfied" };
        }

        if (edge.state === "unavailable") {
            return { color: "#b65a50", dash: "5 4", key: "unavailable" };
        }

        if (edge.state === "pending") {
            return { color: "#b38b43", dash: "6 4", key: "pending" };
        }

        return { color: "#89919c", dash: "4 4", key: "unresolved" };
    }

    function drawEdge(edge, positions, lane) {
        const source = positions.get(edge.source);
        const target = positions.get(edge.target);

        if (!source || !target) return null;

        const style = edgeStyle(edge);

        const sy = source.y + source.height / 2;
        const ty = target.y + target.height / 2;

        let path;

        if (source.x === target.x) {
            const sx = source.x + source.width;
            const tx = target.x + target.width;
            const bend = sx + 30 + (lane % 4) * 10;

            if (edge.source === edge.target) {
                path = `M ${sx} ${sy - 18}
                        C ${bend} ${sy - 18},
                          ${bend} ${sy + 18},
                          ${tx} ${sy + 18}`;
            } else {
                path = `M ${sx} ${sy}
                        C ${bend} ${sy},
                          ${bend} ${ty},
                          ${tx} ${ty}`;
            }
        } else {
            const forward = source.x < target.x;
            const sx = forward
                ? source.x + source.width
                : source.x;

            const tx = forward
                ? target.x
                : target.x + target.width;

            const middle = (sx + tx) / 2;

            path = `M ${sx} ${sy}
                    C ${middle} ${sy},
                      ${middle} ${ty},
                      ${tx} ${ty}`;
        }

        return svgElement("path", {
            class: "graph-edge",
            "data-source": edge.source,
            "data-target": edge.target,
            d: path,
            fill: "none",
            stroke: style.color,
            "stroke-width": 1.8,
            "stroke-dasharray": style.dash,
            "marker-end": `url(#graph-arrow-${style.key})`
        });
    }

    function createMarkers() {
        const defs = svgElement("defs");

        [
            ["source", "#78998a"],
            ["pending", "#b38b43"],
            ["satisfied", "#39845d"],
            ["unavailable", "#b65a50"],
            ["unresolved", "#89919c"]
        ].forEach(([key, color]) => {
            const marker = svgElement("marker", {
                id: `graph-arrow-${key}`,
                markerWidth: 8,
                markerHeight: 8,
                refX: 7,
                refY: 4,
                orient: "auto",
                viewBox: "0 0 8 8"
            });

            marker.appendChild(svgElement("path", {
                d: "M 0 0 L 8 4 L 0 8 Z",
                fill: color
            }));

            defs.appendChild(marker);
        });

        return defs;
    }

    function render(svg, viewport, graph) {
        const layout = layoutGraph(graph);

        viewport.replaceChildren();

        svg.setAttribute(
            "viewBox",
            `0 0 ${layout.width} ${layout.height}`
        );

        svg.setAttribute(
            "preserveAspectRatio",
            "xMidYMid meet"
        );

        viewport.appendChild(createMarkers());

        const edges = svgElement("g", {
            class: "graph-edges"
        });

        graph.edges.forEach((edge, index) => {
            const element = drawEdge(
                edge,
                layout.positions,
                index
            );

            if (element) edges.appendChild(element);
        });

        viewport.appendChild(edges);

        const nodes = svgElement("g", {
            class: "graph-nodes"
        });

        graph.nodes.forEach(node => {
            const position = layout.positions.get(node.id);

            if (position) {
                nodes.appendChild(drawNode(node, position));
            }
        });

        viewport.appendChild(nodes);

        return layout;
    }

    root.NoticeDoneGraphRenderer = Object.freeze({
        render,
        layoutGraph
    });

})(window);
