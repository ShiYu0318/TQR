// The five-view tile generator's single source is src/js/qqr_core.js, kept in step with src/tqr/egg2.py. Bundlers need
// the triCore() plugin from "@tqr/tri-core/vite", as for the solver.
import QQR from "../../src/js/qqr_core.js";
import tables from "../../src/js/qr_tables.json";

QQR.setTables(tables);

export default QQR;
