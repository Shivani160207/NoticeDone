(function (root) {
    "use strict";

    function attach(svg, viewport, layout) {
        const controls = {
            zoomIn: document.getElementById("graph-zoom-in"),
            zoomOut: document.getElementById("graph-zoom-out"),
            fit: document.getElementById("graph-fit"),
            reset: document.getElementById("graph-reset")
        };

        const initial = {
            x: 0,
            y: 0,
            width: layout.width,
            height: layout.height
        };

        let view = { ...initial };
        let drag = null;

        const MIN_ZOOM = 0.5;
        const MAX_ZOOM = 3;
        const ZOOM_STEP = 1.25;
        const listeners = [];

        function listen(element, event, handler, options) {
            element.addEventListener(event, handler, options);
            listeners.push(() =>
                element.removeEventListener(event, handler, options)
            );
        }

        function zoomLevel() {
            return initial.width / view.width;
        }

        function applyView() {
            svg.setAttribute(
                "viewBox",
                `${view.x} ${view.y} ${view.width} ${view.height}`
            );

            controls.zoomIn.disabled =
                zoomLevel() >= MAX_ZOOM - 0.001;

            controls.zoomOut.disabled =
                zoomLevel() <= MIN_ZOOM + 0.001;

            const indicator = document.getElementById(
                "graph-zoom-level"
            );

            if (indicator) {
                indicator.textContent =
                    `${Math.round(zoomLevel() * 100)}%`;
            }
        }

        function svgPoint(clientX, clientY) {
            const matrix = svg.getScreenCTM();

            if (!matrix) return null;

            const point = svg.createSVGPoint();

            point.x = clientX;
            point.y = clientY;

            return point.matrixTransform(matrix.inverse());
        }

        function zoom(factor, anchor = null) {
            const current = zoomLevel();

            const next = Math.max(
                MIN_ZOOM,
                Math.min(MAX_ZOOM, current * factor)
            );

            const ratio = current / next;

            const center = anchor || {
                x: view.x + view.width / 2,
                y: view.y + view.height / 2
            };

            view = {
                x: center.x - (center.x - view.x) * ratio,
                y: center.y - (center.y - view.y) * ratio,
                width: view.width * ratio,
                height: view.height * ratio
            };

            applyView();
        }

        function resetView() {
            view = { ...initial };
            applyView();
        }

        function pointerDown(event) {
            if (!event.isPrimary || event.button !== 0) return;
            if (event.target.closest(".graph-node")) return;

            const matrix = svg.getScreenCTM();

            if (!matrix) return;

            drag = {
                pointerId: event.pointerId,
                clientX: event.clientX,
                clientY: event.clientY,
                startX: view.x,
                startY: view.y,
                inverse: matrix.inverse()
            };

            svg.setPointerCapture(event.pointerId);
            svg.classList.add("is-panning");
        }

        function pointerMove(event) {
            if (!drag || event.pointerId !== drag.pointerId) {
                return;
            }

            const dx = event.clientX - drag.clientX;
            const dy = event.clientY - drag.clientY;

            const offsetX =
                drag.inverse.a * dx + drag.inverse.c * dy;

            const offsetY =
                drag.inverse.b * dx + drag.inverse.d * dy;

            view.x = drag.startX - offsetX;
            view.y = drag.startY - offsetY;

            applyView();
        }

        function stopDrag(event) {
            if (!drag || event.pointerId !== drag.pointerId) {
                return;
            }

            const pointerId = drag.pointerId;
            drag = null;

            svg.classList.remove("is-panning");

            if (svg.hasPointerCapture(pointerId)) {
                svg.releasePointerCapture(pointerId);
            }
        }

        listen(controls.zoomIn, "click", () =>
            zoom(ZOOM_STEP)
        );

        listen(controls.zoomOut, "click", () =>
            zoom(1 / ZOOM_STEP)
        );

        listen(controls.fit, "click", resetView);
        listen(controls.reset, "click", resetView);

        listen(svg, "pointerdown", pointerDown);
        listen(svg, "pointermove", pointerMove);
        listen(svg, "pointerup", stopDrag);
        listen(svg, "pointercancel", stopDrag);
        listen(svg, "lostpointercapture", stopDrag);

        listen(svg, "wheel", event => {
            if (!event.shiftKey) return;

            event.preventDefault();

            const anchor = svgPoint(
                event.clientX,
                event.clientY
            );

            zoom(
                event.deltaY < 0
                    ? ZOOM_STEP
                    : 1 / ZOOM_STEP,
                anchor
            );
        }, { passive: false });

        Object.values(controls).forEach(button => {
            button.disabled = false;
        });

        applyView();

        return {
            reset: resetView,

            destroy() {
                const pointerId = drag?.pointerId;
                drag = null;

                if (
                    pointerId !== undefined &&
                    svg.hasPointerCapture(pointerId)
                ) {
                    svg.releasePointerCapture(pointerId);
                }

                listeners.forEach(remove => remove());

                svg.classList.remove("is-panning");

                Object.values(controls).forEach(button => {
                    button.disabled = true;
                });
            }
        };
    }

    root.NoticeDoneGraphNavigation = Object.freeze({
        attach
    });

})(window);
