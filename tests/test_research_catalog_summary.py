from fastapi.testclient import TestClient

from polar.api import create_app
from polar.config import Settings
from polar.service import Service
from test_research_description import description
from test_research_results import invented_result, value


def test_catalog_projection_preserves_exact_metric_values_without_grid_or_ledger(tmp_path):
    service = Service(Settings('unused', tmp_path))
    record = invented_result()
    strategy, benchmark = [leg['id'] for leg in record['series']]
    exact = value('1.23000000000000000001')
    missing = value(None, 'UNAVAILABLE', 'MISSING_MARK')
    record['metrics'].extend([
        dict(id='sharpe_252_rf0', label='Sharpe', unit='ratio', values={strategy: exact, benchmark: missing}),
        dict(id='max_drawdown', label='Drawdown', unit='fraction', values={strategy: missing, benchmark: exact}),
    ])
    published = service.research_publish(record)
    client = TestClient(create_app(service))
    catalog = client.get('/v1/research/results')
    item = catalog.json()['items'][0]
    assert 'record' not in item
    assert 'series' not in item['summary']
    assert item['content_sha256'] == published['content_sha256']
    assert item['summary'] == {
        'strategy_label': strategy,
        'row_metrics': {
            'sharpe': {'label': 'Sharpe', 'unit': 'ratio', 'point': exact},
            'drawdown': {'label': 'Drawdown', 'unit': 'fraction', 'point': missing},
            'annualized': None,
        },
    }
    detail = client.get('/v1/research/results/' + published['result_id']).json()
    assert item['assessment'] == detail['assessment']
    assert detail['record'] == record
    assert client.get('/v1/research/results/research-' + '0' * 64).status_code == 404


def test_description_catalog_summary_has_no_portfolio_metrics(tmp_path):
    service = Service(Settings('unused', tmp_path, descriptive_writer_enabled=True))
    published = service.research_publish(description())
    client = TestClient(create_app(service))
    item = client.get('/v1/research/results').json()['items'][0]
    assert item['result_id'] == published['result_id']
    assert item['result_schema_version'] == 'polar.research-description/1'
    assert item['summary'] == {'strategy_label': None,
                               'row_metrics': {'sharpe': None, 'drawdown': None, 'annualized': None}}
    assert item['assessment']['native_review']['financial'] == 'NOT_REVIEWED'
