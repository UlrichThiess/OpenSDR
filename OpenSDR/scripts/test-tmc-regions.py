import unittest
from tmc_regions import add_regions


class RegionTests(unittest.TestCase):
    def test_points_roads_and_parent_areas(self):
        rows = [
            {'LCD': '1', 'CLASS': 'A', 'TCD': '3'},
            {'LCD': '10', 'CLASS': 'A', 'TCD': '7', 'NID': '100', 'POL_LCD': '1'},
            {'LCD': '20', 'CLASS': 'A', 'TCD': '7', 'NID': '200', 'POL_LCD': '1'},
            {'LCD': '30', 'CLASS': 'A', 'TCD': '9', 'POL_LCD': '10'},
            {'LCD': '40', 'CLASS': 'L'},
            {'LCD': '41', 'CLASS': 'L', 'ROA_LCD': '40'},
            {'LCD': '50', 'CLASS': 'P', 'POL_LCD': '30', 'SEG_LCD': '41'},
            {'LCD': '51', 'CLASS': 'P', 'POL_LCD': '20', 'ROA_LCD': '40'},
            {'LCD': '52', 'CLASS': 'P', 'POL_LCD': '99'},
        ]
        locations = {row['LCD']: ['Name', 'Road', 0, 0] for row in rows}
        self.assertEqual(add_regions(locations, rows, {'100': 'West', '200': 'East'}), {'10': 'West', '20': 'East'})
        for code, expected in [('1', [10, 20]), ('30', [10]), ('50', [10]), ('40', [10, 20]), ('41', [10]), ('51', [20]), ('52', [])]:
            self.assertEqual(locations[code][4], expected)
            self.assertEqual(locations[code][:4], ['Name', 'Road', 0, 0])

    def test_cycles_and_missing_names_do_not_invent_regions(self):
        rows = [{'LCD': '1', 'CLASS': 'A', 'TCD': '7', 'POL_LCD': '2'},
                {'LCD': '2', 'CLASS': 'A', 'TCD': '9', 'POL_LCD': '1'}]
        locations = {row['LCD']: ['', '', 0, 0] for row in rows}
        self.assertEqual(add_regions(locations, rows, {}), {})
        self.assertTrue(all(row[4] == [] for row in locations.values()))

    def test_national_region_level_is_explicit(self):
        rows = [{'LCD': '1', 'CLASS': 'A', 'TCD': '7', 'NID': '1'},
                {'LCD': '2', 'CLASS': 'A', 'TCD': '8', 'NID': '2', 'POL_LCD': '1'},
                {'LCD': '3', 'CLASS': 'P', 'POL_LCD': '2'}]
        locations = {row['LCD']: ['', '', 0, 0] for row in rows}
        self.assertEqual(add_regions(locations, rows, {'1': 'Province', '2': 'Region'}, 8), {'2': 'Region'})
        self.assertEqual(locations['3'][4], [2])


if __name__ == '__main__':
    unittest.main()
