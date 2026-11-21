//! Bibliothèque AlgoViz pour Rust. Le module `viz` est déclaré automatiquement.
//!
//!     viz::array("a", &v);
//!     viz::compare("a", i, j);
//!     viz::swap("a", i, j);
#![allow(dead_code)]

use std::io::Write;

pub trait Num: Copy {
    fn f(self) -> f64;
}
macro_rules! impl_num { ($($t:ty),*) => { $(impl Num for $t { fn f(self) -> f64 { self as f64 } })* } }
impl_num!(i8, i16, i32, i64, i128, isize, u8, u16, u32, u64, u128, usize, f32, f64);

pub trait VarValue {
    fn json(&self) -> String;
}
macro_rules! impl_var_num { ($($t:ty),*) => { $(impl VarValue for $t { fn json(&self) -> String { num((*self).f()) } })* } }
impl_var_num!(i8, i16, i32, i64, i128, isize, u8, u16, u32, u64, u128, usize, f32, f64);
impl VarValue for bool { fn json(&self) -> String { self.to_string() } }
impl VarValue for &str { fn json(&self) -> String { s(self) } }
impl VarValue for String { fn json(&self) -> String { s(self) } }

pub fn s(x: &str) -> String {
    let mut o = String::from("\"");
    for c in x.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\n' => o.push_str("\\n"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}
pub fn num(v: f64) -> String {
    if v.is_finite() { format!("{}", v) } else { "null".into() }
}
fn list<T: Num>(v: &[T]) -> String {
    let parts: Vec<String> = v.iter().map(|x| num(x.f())).collect();
    format!("[{}]", parts.join(","))
}

pub fn emit(json: &str) {
    let out = std::io::stdout();
    let mut lock = out.lock();
    let _ = writeln!(lock, "@@VIZ@@{}", json);
}

// ---------- tableaux ----------
pub fn array<T: Num>(id: &str, values: &[T]) {
    emit(&format!(r#"{{"t":"array","id":{},"values":{}}}"#, s(id), list(values)));
}
pub fn set<T: Num>(id: &str, i: usize, v: T) {
    emit(&format!(r#"{{"t":"set","id":{},"i":{},"v":{}}}"#, s(id), i, num(v.f())));
}
pub fn swap(id: &str, i: usize, j: usize) {
    emit(&format!(r#"{{"t":"swap","id":{},"i":{},"j":{}}}"#, s(id), i, j));
}
pub fn compare(id: &str, i: usize, j: usize) {
    emit(&format!(r#"{{"t":"compare","id":{},"i":{},"j":{}}}"#, s(id), i, j));
}
pub fn mark(id: &str, indices: &[usize], kind: &str) {
    emit(&format!(r#"{{"t":"mark","id":{},"indices":{},"kind":{}}}"#, s(id), list(indices), s(kind)));
}
pub fn pointer(id: &str, name: &str, i: Option<usize>) {
    let v = i.map(|x| x.to_string()).unwrap_or_else(|| "null".into());
    emit(&format!(r#"{{"t":"pointer","id":{},"name":{},"i":{}}}"#, s(id), s(name), v));
}

// ---------- grilles ----------
pub fn grid<T: Num>(id: &str, g: &[Vec<T>]) {
    let rows: Vec<String> = g.iter().map(|r| list(r)).collect();
    emit(&format!(r#"{{"t":"grid","id":{},"values":[{}]}}"#, s(id), rows.join(",")));
}
pub fn cell<T: Num>(id: &str, r: usize, c: usize, v: T) {
    emit(&format!(r#"{{"t":"cell","id":{},"r":{},"c":{},"v":{}}}"#, s(id), r, c, num(v.f())));
}
pub fn cell_mark(id: &str, r: usize, c: usize, kind: &str) {
    emit(&format!(r#"{{"t":"cell","id":{},"r":{},"c":{},"kind":{}}}"#, s(id), r, c, s(kind)));
}

// ---------- graphes (noeuds 0..n-1) ----------
pub fn graph(id: &str, n: usize, edges: &[(usize, usize, f64)], directed: bool) {
    let nodes: Vec<String> = (0..n).map(|i| format!(r#"{{"id":"{}"}}"#, i)).collect();
    let eds: Vec<String> = edges
        .iter()
        .map(|(u, v, w)| format!(r#"{{"from":"{}","to":"{}","w":{}}}"#, u, v, num(*w)))
        .collect();
    emit(&format!(
        r#"{{"t":"graph","id":{},"nodes":[{}],"edges":[{}],"directed":{}}}"#,
        s(id), nodes.join(","), eds.join(","), directed
    ));
}
pub fn node(id: &str, n: usize, kind: &str) {
    emit(&format!(r#"{{"t":"node","id":{},"node":"{}","kind":{}}}"#, s(id), n, s(kind)));
}
pub fn edge(id: &str, u: usize, v: usize, kind: &str) {
    emit(&format!(r#"{{"t":"edge","id":{},"from":"{}","to":"{}","kind":{}}}"#, s(id), u, v, s(kind)));
}

// ---------- courbes ----------
pub fn point<X: Num, Y: Num>(id: &str, x: X, y: Y, series: &str) {
    emit(&format!(r#"{{"t":"point","id":{},"x":{},"y":{},"series":{}}}"#, s(id), num(x.f()), num(y.f()), s(series)));
}

// ---------- divers ----------
pub fn var<V: VarValue>(name: &str, value: V) {
    emit(&format!(r#"{{"t":"var","name":{},"value":{}}}"#, s(name), value.json()));
}
pub fn step(label: &str) {
    emit(&format!(r#"{{"t":"step","label":{}}}"#, s(label)));
}
pub fn line(n: u32) {
    emit(&format!(r#"{{"t":"line","n":{}}}"#, n));
}
