// Bibliothèque AlgoViz pour C++ (header-only).
//   #include "viz.hpp"
//   viz::array("a", v); viz::compare("a", i, j); viz::swap("a", i, j);
#pragma once
#include <chrono>
#include <cmath>
#include <cstdio>
#include <initializer_list>
#include <string>
#include <tuple>
#include <type_traits>
#include <utility>
#include <vector>

namespace viz {
namespace detail {
inline std::chrono::steady_clock::time_point& last_flush() {
  static auto t = std::chrono::steady_clock::now();
  return t;
}
inline std::string str(const std::string& s) {
  std::string o = "\"";
  for (char c : s) {
    switch (c) {
      case '"': o += "\\\""; break;
      case '\\': o += "\\\\"; break;
      case '\n': o += "\\n"; break;
      case '\t': o += "\\t"; break;
      default:
        if (static_cast<unsigned char>(c) < 0x20) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); o += b; }
        else o += c;
    }
  }
  return o + "\"";
}
inline std::string num(double v) {
  if (!std::isfinite(v)) return "null";
  char b[32];
  std::snprintf(b, sizeof b, "%.10g", v);
  return b;
}
template <class T> std::string list(const std::vector<T>& v) {
  std::string o = "[";
  for (size_t i = 0; i < v.size(); ++i) { if (i) o += ','; o += num(static_cast<double>(v[i])); }
  return o + "]";
}
inline void emit(const std::string& json) {
  std::fputs("@@VIZ@@", stdout);
  std::fputs(json.c_str(), stdout);
  std::fputc('\n', stdout);
  auto now = std::chrono::steady_clock::now();
  if (now - last_flush() > std::chrono::milliseconds(30)) { std::fflush(stdout); last_flush() = now; }
}
}  // namespace detail

using detail::num;
using detail::str;

// ---------- tableaux ----------
template <class T> void array(const std::string& id, const std::vector<T>& values, const std::string& label = "") {
  detail::emit("{\"t\":\"array\",\"id\":" + str(id) + ",\"values\":" + detail::list(values) +
               (label.empty() ? "" : ",\"label\":" + str(label)) + "}");
}
template <class T, size_t N> void array(const std::string& id, const T (&a)[N], const std::string& label = "") {
  array(id, std::vector<double>(a, a + N), label);
}
inline void set(const std::string& id, long i, double v) {
  detail::emit("{\"t\":\"set\",\"id\":" + str(id) + ",\"i\":" + std::to_string(i) + ",\"v\":" + num(v) + "}");
}
inline void swap(const std::string& id, long i, long j) {
  detail::emit("{\"t\":\"swap\",\"id\":" + str(id) + ",\"i\":" + std::to_string(i) + ",\"j\":" + std::to_string(j) + "}");
}
inline void compare(const std::string& id, long i, long j) {
  detail::emit("{\"t\":\"compare\",\"id\":" + str(id) + ",\"i\":" + std::to_string(i) + ",\"j\":" + std::to_string(j) + "}");
}
inline void mark(const std::string& id, const std::vector<long>& idx, const std::string& kind = "active") {
  detail::emit("{\"t\":\"mark\",\"id\":" + str(id) + ",\"indices\":" + detail::list(idx) + ",\"kind\":" + str(kind) + "}");
}
inline void mark(const std::string& id, long i, const std::string& kind = "active") { mark(id, std::vector<long>{i}, kind); }
inline void pointer(const std::string& id, const std::string& name, long i) {
  detail::emit("{\"t\":\"pointer\",\"id\":" + str(id) + ",\"name\":" + str(name) + ",\"i\":" +
               (i < 0 ? std::string("null") : std::to_string(i)) + "}");
}

// ---------- grilles ----------
template <class T> void grid(const std::string& id, const std::vector<std::vector<T>>& g, const std::string& label = "") {
  std::string o = "[";
  for (size_t r = 0; r < g.size(); ++r) { if (r) o += ','; o += detail::list(g[r]); }
  detail::emit("{\"t\":\"grid\",\"id\":" + str(id) + ",\"values\":" + o + "]" +
               (label.empty() ? "" : ",\"label\":" + str(label)) + "}");
}
inline void cell(const std::string& id, long r, long c, double v) {
  detail::emit("{\"t\":\"cell\",\"id\":" + str(id) + ",\"r\":" + std::to_string(r) + ",\"c\":" + std::to_string(c) + ",\"v\":" + num(v) + "}");
}
inline void cell_mark(const std::string& id, long r, long c, const std::string& kind) {
  detail::emit("{\"t\":\"cell\",\"id\":" + str(id) + ",\"r\":" + std::to_string(r) + ",\"c\":" + std::to_string(c) + ",\"kind\":" + str(kind) + "}");
}

// ---------- graphes (noeuds 0..n-1) ----------
inline void graph(const std::string& id, int n, const std::vector<std::tuple<int, int, double>>& edges, bool directed = false) {
  std::string nodes = "[", eds = "[";
  for (int i = 0; i < n; ++i) { if (i) nodes += ','; nodes += "{\"id\":\"" + std::to_string(i) + "\"}"; }
  for (size_t k = 0; k < edges.size(); ++k) {
    if (k) eds += ',';
    auto [u, v, w] = edges[k];
    eds += "{\"from\":\"" + std::to_string(u) + "\",\"to\":\"" + std::to_string(v) + "\",\"w\":" + num(w) + "}";
  }
  detail::emit("{\"t\":\"graph\",\"id\":" + str(id) + ",\"nodes\":" + nodes + "],\"edges\":" + eds + "],\"directed\":" + (directed ? "true" : "false") + "}");
}
inline void graph(const std::string& id, int n, const std::vector<std::pair<int, int>>& edges, bool directed = false) {
  std::string nodes = "[", eds = "[";
  for (int i = 0; i < n; ++i) { if (i) nodes += ','; nodes += "{\"id\":\"" + std::to_string(i) + "\"}"; }
  for (size_t k = 0; k < edges.size(); ++k) {
    if (k) eds += ',';
    eds += "{\"from\":\"" + std::to_string(edges[k].first) + "\",\"to\":\"" + std::to_string(edges[k].second) + "\"}";
  }
  detail::emit("{\"t\":\"graph\",\"id\":" + str(id) + ",\"nodes\":" + nodes + "],\"edges\":" + eds + "],\"directed\":" + (directed ? "true" : "false") + "}");
}
inline void node(const std::string& id, int n, const std::string& kind, const std::string& label = "") {
  detail::emit("{\"t\":\"node\",\"id\":" + str(id) + ",\"node\":\"" + std::to_string(n) + "\",\"kind\":" + str(kind) +
               (label.empty() ? "" : ",\"label\":" + str(label)) + "}");
}
inline void edge(const std::string& id, int u, int v, const std::string& kind) {
  detail::emit("{\"t\":\"edge\",\"id\":" + str(id) + ",\"from\":\"" + std::to_string(u) + "\",\"to\":\"" + std::to_string(v) + "\",\"kind\":" + str(kind) + "}");
}

// ---------- courbes ----------
inline void point(const std::string& id, double x, double y, const std::string& series = "") {
  detail::emit("{\"t\":\"point\",\"id\":" + str(id) + ",\"x\":" + num(x) + ",\"y\":" + num(y) +
               (series.empty() ? "" : ",\"series\":" + str(series)) + "}");
}

// ---------- divers ----------
template <class T>
  requires(std::is_arithmetic_v<T> && !std::is_same_v<T, bool>)
void var(const std::string& name, T v) {
  detail::emit("{\"t\":\"var\",\"name\":" + str(name) + ",\"value\":" + num(static_cast<double>(v)) + "}");
}
inline void var(const std::string& name, const std::string& v) { detail::emit("{\"t\":\"var\",\"name\":" + str(name) + ",\"value\":" + str(v) + "}"); }
inline void var(const std::string& name, const char* v) { var(name, std::string(v)); }
inline void var(const std::string& name, bool v) { detail::emit("{\"t\":\"var\",\"name\":" + str(name) + ",\"value\":" + (v ? "true" : "false") + "}"); }
inline void step(const std::string& label) { detail::emit("{\"t\":\"step\",\"label\":" + str(label) + "}"); }
inline void line(int n) { detail::emit("{\"t\":\"line\",\"n\":" + std::to_string(n) + "}"); }
}  // namespace viz

#define VIZ_LINE() viz::line(__LINE__)
