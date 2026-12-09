"""Impact analysis against a fixture whose dependency graph is known by construction.

Ground truth (A -> B means "A uses B"):

    PaymentController   -> OrderService
    OrderService        -> PaymentService
    InvoiceService      -> PaymentService
    NotificationService -> InvoiceService
    ReportService       -> OrderService, InvoiceService      (two shortest routes to PaymentService)
    EscalationService  <-> NotificationService                (cycle, beyond depth 2)
    PaymentService      -> PaymentService                     (self-reference: never an edge)
    CardPayment implements Gateway; Checkout -> Gateway       (polymorphic consumer)
    Gateway.Config is nested in Gateway AND has a Gateway field (a real consumer of the abstraction)
    Gateway.Plain is nested in Gateway and does not use it    (not a polymorphic consumer)
    a.util.Util / b.util.Util                                 (same simple name, different packages)
    Order.Line (nested record), Status (enum)                 (non-class targets)
"""

import pytest

from seir_analysis import AmbiguousComponentError, analyze_sources

S = "shop."

SOURCES = {
    "shop/PaymentService.java": """package shop;
        public class PaymentService {
            private PaymentService self;
            public void pay() { self.pay(); }
        }""",
    "shop/OrderService.java": """package shop;
        public class OrderService {
            private final PaymentService payments = new PaymentService();
            public void place() { payments.pay(); }
        }""",
    "shop/InvoiceService.java": """package shop;
        public class InvoiceService {
            void bill(PaymentService p) { p.pay(); }
        }""",
    "shop/PaymentController.java": """package shop;
        public class PaymentController { OrderService orders; }""",
    "shop/NotificationService.java": """package shop;
        public class NotificationService { InvoiceService invoices; EscalationService escalation; }""",
    "shop/ReportService.java": """package shop;
        public class ReportService { OrderService orders; InvoiceService invoices; }""",
    "shop/EscalationService.java": """package shop;
        public class EscalationService { NotificationService notifications; }""",
    "shop/Gateway.java": """package shop;
        public interface Gateway { void charge(); class Config { Gateway fallback; } class Plain {} }""",
    "shop/CardPayment.java": """package shop;
        public class CardPayment implements Gateway { public void charge() {} }""",
    "shop/Checkout.java": """package shop;
        public class Checkout { private Gateway gateway; void go() { gateway.charge(); } }""",
    "shop/Order.java": """package shop;
        public class Order { record Line(int qty) {} Status status; }""",
    "shop/Status.java": """package shop;
        public enum Status { NEW, PAID; boolean done() { return this == PAID; } }""",
    "shop/Shipping.java": """package shop;
        public class Shipping { Order.Line line; Status status; }""",
    "a/util/Util.java": "package a.util; public class Util { public static void run() {} }",
    "b/util/Util.java": "package b.util; public class Util {}",
    "c/Client.java": "package c; import a.util.Util; class Client { void f() { Util.run(); } }",
}


@pytest.fixture(scope="module")
def fixture():
    return analyze_sources(SOURCES)


def _is_valid_path(graph, path):
    return all(graph.g.has_edge(a, b) for a, b in zip(path, path[1:]))


def test_direct_and_indirect_dependents(fixture):
    report = fixture.impact("PaymentService")
    assert report.direct_dependents == [S + "InvoiceService", S + "OrderService"]
    assert report.dependents_by_depth[2] == [S + "NotificationService", S + "PaymentController", S + "ReportService"]
    assert report.dependents_by_depth[3] == [S + "EscalationService"]
    assert report.max_dependency_depth == 3
    assert report.to_dict()["impact_size"] == 6
    assert S + "PaymentService" not in report.affected_components  # self-reference is not a dependent


def test_multiple_routes_report_exactly_one_shortest_path(fixture):
    report = fixture.impact("PaymentService")
    path = report.impact_paths[S + "ReportService"]
    assert len(path) == 3 and path[0] == S + "ReportService" and path[-1] == S + "PaymentService"
    assert path[1] in (S + "OrderService", S + "InvoiceService")
    assert _is_valid_path(fixture.graph, path)


def test_cycle_terminates_and_is_reported(fixture):
    report = fixture.impact("InvoiceService")
    assert report.direct_dependents == [S + "NotificationService", S + "ReportService"]
    assert report.indirect_dependents == [S + "EscalationService"]
    assert fixture.impact("NotificationService").cycle_members == [S + "EscalationService", S + "NotificationService"]


def test_max_depth_truncates(fixture):
    report = fixture.impact("PaymentService", max_depth=2)
    assert report.max_dependency_depth == 2 and S + "EscalationService" not in report.affected_components
    assert report.to_dict()["max_depth_limit"] == 2


def test_polymorphic_dependents(fixture):
    report = fixture.impact("CardPayment")
    assert report.affected_components == []
    # Being nested in the interface alone is not use; Config's Gateway field is.
    assert report.polymorphic_dependents == [S + "Checkout", S + "Gateway.Config"]


def test_nested_record_and_enum_targets(fixture):
    line = fixture.impact("Order.Line")
    assert line.component == S + "Order.Line" and line.kind == "record"
    assert S + "Shipping" in line.direct_dependents
    status = fixture.impact("Status")
    assert status.kind == "enum" and status.direct_dependents == [S + "Order", S + "Shipping"]
    assert status.metrics["method_count"] == 1


def test_same_simple_name_in_different_packages(fixture):
    with pytest.raises(AmbiguousComponentError):
        fixture.impact("Util")
    assert fixture.impact("a.util.Util").direct_dependents == ["c.Client"]
    assert fixture.impact("b.util.Util").affected_components == []
    sites = fixture.impact("a.util.Util").call_sites
    assert [(c["caller"], c["kind"], c["target_member"], c["line"]) for c in sites] == [
        ("c.Client", "static_call", "run", 1)]


def test_call_sites_have_file_line_and_member(fixture):
    sites = fixture.impact("PaymentService").call_sites
    assert {(c["caller"], c["caller_member"], c["kind"], c["target_member"], c["file"], c["line"]) for c in sites} == {
        (S + "InvoiceService", "bill", "method_call", "pay", "shop/InvoiceService.java", 3),
        (S + "OrderService", "<field>", "instantiation", "<init>", "shop/OrderService.java", 3),
        (S + "OrderService", "place", "method_call", "pay", "shop/OrderService.java", 4),
    }


@pytest.mark.parametrize("which", ["fixture", "shop"])
def test_path_invariants_hold_for_every_component(which, fixture, shop):
    analysis = fixture if which == "fixture" else shop
    for component in analysis.graph.g:
        for limit in (None, 1, 2):
            report = analysis.impact(component, max_depth=limit)
            assert set(report.impact_paths) == set(report.affected_components)
            assert not set(report.direct_dependents) & set(report.indirect_dependents)
            for node, path in report.impact_paths.items():
                hops = len(path) - 1
                assert path[0] == node and path[-1] == report.component
                assert _is_valid_path(analysis.graph, path)
                assert len(set(path)) == len(path)
                assert node in report.dependents_by_depth[hops]
                assert (hops == 1) == (node in report.direct_dependents)
                assert limit is None or hops <= limit
                assert hops <= report.max_dependency_depth
