import json
import os
import sys
from io import BytesIO

if sys.stdout is None:
    sys.stdout = open(os.devnull, 'w')
if sys.stderr is None:
    sys.stderr = open(os.devnull, 'w')
import copy
import random
import time
from flask import Flask, render_template, request, send_file
import pandas as pd
import requests

language_codes = {
    'german': '_ng=ZGU=',
    'french': '_ng=ZnI=',
    'italian': '_ng=aXQ=',
    'english': '_ng=ZW4='
}

code_languages = {
    '_ng=ZGU=': 'de',
    '_ng=ZnI=': 'fr',
    '_ng=aXQ=': 'it',
    '_ng=ZW4=': 'en'
}

def _get_base_path():
    if getattr(sys, 'frozen', False):
        if hasattr(sys, '_MEIPASS'):  # PyInstaller
            return sys._MEIPASS
        return os.path.dirname(sys.executable)  # py2exe
    return os.path.abspath('.')


_base = _get_base_path()

if getattr(sys, 'frozen', False):
    app = Flask(__name__,
                template_folder=os.path.join(_base, 'templates'),
                static_folder=os.path.join(_base, 'static'))
else:
    app = Flask(__name__)


def get_correct_path(relative_path):
    return os.path.join(_get_base_path(), relative_path)


headers = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Encoding': 'gzip, deflate, br',
    'Accept-Language': 'en-GB,en-US;q=0.9,en;q=0.8',
    'Connection': 'keep-alive',
    'Host': 'www.job-room.ch',
    'Referer': 'https://www.job-room.ch/candidate-search',
    'X-Requested-With': 'XMLHttpRequest'
}




class ServerRequests:

    def __init__(self):
        self._auth_token = ''
        self._data_frame = None
        self._langauge = None
        self._skills = []
        self._occupations = []
        self._classifications = []
        self._localities = []
        self._cantons = []
        self._profile_ids_cache = None
        self.user_agents = [agent.strip() for agent in open(get_correct_path('user_agents.txt')).readlines()]

    def set_langauge(self, lan):
        self._langauge = lan
        headers['Cookie'] = f'NG_TRANSLATE_LANG_KEY={code_languages[lan]}'

    def set_skills(self, skills):
        self._skills = skills

    def set_token(self, token):
        headers['Authorization'] = token
        self._auth_token = token

    def get_data_frame(self):
        return self._data_frame

    def get_categories(self, category):
        url = f'https://www.job-room.ch/referenceservice/api/_search/occupations/label?prefix={category}&types=AVAM,CHISCO3,CHISCO5&resultSize=10&{self._langauge}'
        categories = self._make_request(url)
        occupations = categories['occupations']
        classifications = categories['classifications']
        self._occupations = occupations
        self._classifications = classifications
        if occupations:
            occupations = [{'id': option['id'], 'name': option['label']} for option in occupations]
        if classifications:
            classifications = [{'id': option['id'], 'name': option['label']} for option in classifications]
        return occupations, classifications

    def get_locations(self, location):
        url = f'https://www.job-room.ch/referenceservice/api/_search/localities?prefix={location}&resultSize=10&distinctByLocalityCity=true&{self._langauge}'
        locations = self._make_request(url)
        localities = locations['localities'] if 'localities' in locations else None
        cantons = locations['cantons'] if 'cantons' in locations else None
        self._localities = localities
        self._cantons = cantons
        if localities:
            localities = [{'id': locality['id'], 'name': locality['city']} for locality in localities]
        if cantons:
            cantons = [{'code': canton['code'], 'name': canton['name']} for canton in cantons]
        return localities, cantons

    def _make_request(self, url):
        headers['User-Agent'] = random.choice(self.user_agents)
        response = requests.get(url, headers=headers)
        if response.status_code == 200:
            return response.json()
        return None

    def _seperate_categories(self, categories):
        classificatios_ = []
        occuptions_ = []
        for category in categories:
            for option in self._occupations:
                if option['id'] == category:
                    occuptions_.append(option)
                    break
            for option in self._classifications:
                if option['id'] == category:
                    classificatios_.append(option)
                    break
        return occuptions_, classificatios_

    def count_query_results(self, categories_selected, distance, locality, canton_code, langauge, written, spoken,
                            degree=None, graduation=None, experience=None, availability=None,
                            workload_min=10, workload_max=100, driving_licence=None, work_form=None):
        occupations_selected, classifications_selected = self._seperate_categories(categories_selected)
        locality_data = self._get_data_of_id(locality, self._localities)
        post_data = self._make_post_data(
            occupations_selected, classifications_selected,
            distance, locality_data, canton_code, langauge, written, spoken,
            degree, graduation, experience, availability, workload_min, workload_max, driving_licence, work_form
        )
        profiles = self._make_post_query(post_data)
        profile_ids = []
        for profile in profiles:
            for profile_ in profile:
                profile_ids.append(profile_['candidateProfile']['id'])
        self._profile_ids_cache = profile_ids
        return len(profile_ids)

    def get_query_results(self, categories_selected, distance, locality, canton_code, langauge, written, spoken,
                          degree=None, graduation=None, experience=None, availability=None,
                          workload_min=10, workload_max=100, driving_licence=None, work_form=None, limit=None):
        if self._profile_ids_cache is not None:
            profile_ids = self._profile_ids_cache
            self._profile_ids_cache = None
        else:
            occupations_selected, classifications_selected = self._seperate_categories(categories_selected)
            locality = self._get_data_of_id(locality, self._localities)
            post_data = self._make_post_data(
                occupations_selected, classifications_selected,
                distance, locality, canton_code, langauge, written, spoken,
                degree, graduation, experience, availability, workload_min, workload_max, driving_licence, work_form
            )
            profiles = self._make_post_query(post_data)
            profile_ids = []
            for profile in profiles:
                for profile_ in profile:
                    profile_ids.append(profile_['candidateProfile']['id'])
        if limit is not None:
            profile_ids = profile_ids[:limit]
        if profile_ids:
            return self._extract_detailed_profiles(profile_ids)
        return None

    def _extract_detailed_profiles(self, profile_ids):
        profiles_data = []
        iterator = 1

        print('Total profiles: ', len(profile_ids))
        for id in profile_ids:
            print('Extracting Profile : ', id)

            single_profile_data = {'Number': iterator}

            url = f'https://www.job-room.ch/candidateservice/api/candidates/{id}?{self._langauge}'
            headers['User-Agent'] = random.choice(self.user_agents)
            headers['Referer'] = f'https://www.job-room.ch/candidate-search/{id}'
            headers['Authorization'] = self._auth_token
            response = requests.get(url, headers=headers)

            if response.status_code == 409:
                time.sleep(5)
                response = requests.get(url, headers=headers)
                if response.status_code == 409:
                    time.sleep(10)
                    response = requests.get(url, headers=headers)

            if response.status_code == 403:
                url = f'https://www.job-room.ch/candidateservice/api/candidates/profiles/{id}'
                headers['User-Agent'] = random.choice(self.user_agents)
                headers['Referer'] = 'https://www.job-room.ch/candidate-search'
                response = requests.get(url, headers=headers)
                if response.status_code == 200:
                    response = response.json()
                    single_profile_data['ID'] = response['candidateProfile']['externalId']
                    single_profile_data['Link'] = f'https://www.job-room.ch/candidate-search/{id}'
                    single_profile_data['Ausbildung'] = response['candidateProfile']['highestDegree']
                    last_occupation_code = None
                    experiences = response['candidateProfile']['jobExperiences']
                    for experience in experiences:
                        if experience['lastJob']:
                            last_occupation_code = experience['occupation']['avamCode']
                            break
                    if last_occupation_code is None:
                        last_occupation_code = experiences[0]['occupation']['avamCode'] if len(experiences) > 0 else None
                    if last_occupation_code:
                        response_occup = requests.get(
                            f'https://www.job-room.ch/referenceservice/api/occupations/label/AVAM/{last_occupation_code}?{self._langauge}',
                            headers=headers
                        )
                        occ_json = response_occup.json()
                        single_profile_data['zuletzt_ausgeubter_beruf'] = str(occ_json['m']).encode('ascii', 'ignore').decode() if 'm' in occ_json else None
                    else:
                        single_profile_data['Zuletzt-ausgeubter-beruf'] = None
                    single_profile_data['Fuhrerausweise'] = ','.join(response['candidateProfile']['drivingCategories'])
                    single_profile_data['Name'] = None
                    single_profile_data['Nationality'] = None
                    single_profile_data['Adresse'] = None
                    single_profile_data['Mobiltelefon'] = None
                    single_profile_data['Telefon'] = None
                    single_profile_data['KOMMENTAR'] = ''
                    single_profile_data['STATUS'] = ''
                    profiles_data.append(single_profile_data)
                    iterator += 1
                    time.sleep(2)
                continue

            if response.status_code == 200:
                response = response.json()
                single_profile_data['ID'] = response['externalId']
                single_profile_data['Link'] = f'https://www.job-room.ch/candidate-search/{response["id"]}'
                single_profile_data['Ausbildung'] = response['candidateProfile']['highestDegree']
                last_occupation_code = None
                experiences = response['candidateProfile']['jobExperiences']
                for experience in experiences:
                    if experience['lastJob']:
                        last_occupation_code = experience['occupation']['avamCode']
                        break
                if last_occupation_code is None:
                    last_occupation_code = experiences[0]['occupation']['avamCode'] if len(experiences) > 0 else None
                if last_occupation_code:
                    response_occup = requests.get(
                        f'https://www.job-room.ch/referenceservice/api/occupations/label/AVAM/{last_occupation_code}?{self._langauge}',
                        headers=headers
                    )
                    occ_json = response_occup.json()
                    single_profile_data['zuletzt_ausgeubter_beruf'] = str(occ_json['m']).encode('ascii', 'ignore').decode() if 'm' in occ_json else None
                else:
                    single_profile_data['Zuletzt-ausgeubter-beruf'] = None
                single_profile_data['Fuhrerausweise'] = ','.join(response['candidateProfile']['drivingCategories'])
                name = ''
                if response['firstName']:
                    name += response['firstName']
                if response['lastName']:
                    name += ' ' + response['lastName']
                single_profile_data['Name'] = name
                single_profile_data['Nationality'] = response['nationalityCode']
                address = ''
                if response['address']['street']:
                    address += response['address']['street']
                if response['address']['zipCode']:
                    address += ' ' + response['address']['zipCode']
                if response['address']['city']:
                    address += ' ' + response['address']['city']
                single_profile_data['Adresse'] = address
                single_profile_data['Mobiltelefon'] = response['mobile']
                single_profile_data['Telefon'] = response['phone']
                single_profile_data['KOMMENTAR'] = ''
                single_profile_data['STATUS'] = ''
                profiles_data.append(single_profile_data)
                iterator += 1
                time.sleep(2)

        self._data_frame = pd.DataFrame(profiles_data)
        return profiles_data

    def _make_post_query(self, post_data):
        new_headers = copy.deepcopy(headers)
        new_headers['User-Agent'] = random.choice(self.user_agents)
        new_headers['Content-Type'] = 'application/json'
        post_response = []
        for i in range(500):
            url = f'https://www.job-room.ch/candidateservice/api/_search/candidates?page={i}&size=20&{self._langauge}'
            response = requests.post(url, headers=new_headers, json=post_data)
            if response.json():
                post_response.append(response.json())
                if len(response.json()) < 20:
                    break
        return post_response

    def _get_data_of_id(self, id, data_list):
        for option in data_list:
            if option['id'] == id:
                return option
        return None

    def _make_post_data(self, occup_sel, class_sel, distance, locality, canton_code, langauge, written, spoken,
                        degree=None, graduation=None, experience=None, availability=None,
                        workload_min=10, workload_max=100, driving_licence=None, work_form=None):
        occupation_codes = []
        occupation_data = []

        for category in occup_sel:
            mapping_type = 'BFS'
            occupation_data.append({
                'id': category['id'],
                'type': category['type'],
                'value': category['code'],
                'mapping': {
                    'type': mapping_type,
                    'value': category['mappings'][mapping_type],
                }
            })
        classification_data = []
        for category in class_sel:
            classification_data.append({
                'id': category['id'],
                'type': category['type'],
                'value': category['code'],
                'classifier': category['classifier'],
            })
        if len(occupation_data) > 0:
            occupation_codes.extend(occupation_data)
        if len(classification_data) > 0:
            occupation_codes.extend(classification_data)

        post_data = {
            'occupationCodes': occupation_codes,
            'skills': self._skills,
        }

        if locality:
            post_data['cantonCode'] = locality['cantonCode']
        else:
            post_data['cantonCode'] = canton_code

        post_data['regionCode'] = None
        post_data['degree'] = degree
        post_data['graduation'] = graduation
        post_data['experience'] = experience
        post_data['residence'] = []
        post_data['availability'] = availability
        post_data['workLoad'] = {'min': int(workload_min), 'max': int(workload_max)}
        post_data['drivingLicenceCategory'] = driving_licence
        post_data['workForm'] = work_form

        if langauge != 'null':
            post_data['languageSkills'] = [{'code': langauge, 'written': written, 'spoken': spoken}]
        else:
            post_data['languageSkills'] = []

        if locality and int(distance) > 0:
            if 'geoPoint' in locality:
                geo_point = locality['geoPoint']
            else:
                geo_point = {'lat': locality['lat'], 'lon': locality['lon']}
            post_data['radiusSearchRequest'] = {
                'geoPoint': geo_point,
                'distance': int(distance)
            }
        else:
            post_data['radiusSearchRequest'] = None

        return post_data


service = ServerRequests()


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/set-token', methods=['POST'])
def set_token():
    if request.method == 'POST':
        token = request.form.get('token')
        service.set_token(token)
        return json.dumps({'Valid': True})


@app.route('/search', methods=['POST'])
def search_results():
    if request.method == 'POST':
        location = request.form.get('location')
        category = request.form.get('category')
        skills = request.form.getlist('skill[]')
        occupations, classifications = service.get_categories(category)
        service.set_skills(skills)
        locals_, cantons = service.get_locations(location)
        return json.dumps({
            'categories': {'occupations': occupations, 'classifications': classifications},
            'locations': {'locals': locals_, 'cantons': cantons}
        })


@app.route('/set-language', methods=['POST'])
def set_langauge():
    if request.method == 'POST':
        language = request.form.get('langauge')
        service.set_langauge(language_codes[language])
        return json.dumps({'set': language_codes[language]})


def _none_or_val(v):
    return None if not v or v == 'null' else v


def _parse_extract_params():
    categories = json.loads(request.form.get('categories'))
    location = request.form.get('location')
    distance = request.form.get('distance')
    langauge = request.form.get('langauge')
    written = request.form.get('written')
    spoken = request.form.get('spoken')
    degree = _none_or_val(request.form.get('degree'))
    graduation = request.form.get('graduation', 'null') or 'null'
    if graduation == 'null':
        graduation = None
    experience = _none_or_val(request.form.get('experience'))
    availability = _none_or_val(request.form.get('availability'))
    workload_min = request.form.get('workload_min', 10)
    workload_max = request.form.get('workload_max', 100)
    driving_licence = _none_or_val(request.form.get('driving_licence'))
    work_form = _none_or_val(request.form.get('work_form'))
    return (categories, location, distance, langauge, written, spoken,
            degree, graduation, experience, availability, workload_min, workload_max,
            driving_licence, work_form)


@app.route('/count-profiles', methods=['POST'])
def count_profiles():
    if request.method == 'POST':
        (categories, location, distance, langauge, written, spoken,
         degree, graduation, experience, availability, workload_min, workload_max,
         driving_licence, work_form) = _parse_extract_params()
        count = 0
        if len(categories) > 0:
            count = service.count_query_results(
                categories, distance, location, location, langauge, written, spoken,
                degree, graduation, experience, availability, workload_min, workload_max, driving_licence, work_form
            )
        return json.dumps({'count': count})


@app.route('/extract', methods=['POST'])
def extract_profiles():
    if request.method == 'POST':
        (categories, location, distance, langauge, written, spoken,
         degree, graduation, experience, availability, workload_min, workload_max,
         driving_licence, work_form) = _parse_extract_params()
        limit_val = request.form.get('limit')
        limit = int(limit_val) if limit_val else None
        if len(categories) > 0:
            service.get_query_results(
                categories, distance, location, location, langauge, written, spoken,
                degree, graduation, experience, availability, workload_min, workload_max, driving_licence, work_form,
                limit=limit
            )
        return json.dumps({'extracted': True})


@app.route('/download', methods=['GET'])
def download_file():
    dataframe = service.get_data_frame()
    output = BytesIO()
    writer = pd.ExcelWriter(output, engine='xlsxwriter')
    pd.DataFrame(dataframe).to_excel(writer, sheet_name='Profiles')
    writer.close()
    output.seek(0)
    return send_file(output, download_name='profiles.xlsx')


if __name__ == '__main__':
    import webbrowser
    is_frozen = getattr(sys, 'frozen', False)
    if is_frozen:
        webbrowser.open('http://127.0.0.1:5000')
    app.run(debug=not is_frozen, use_reloader=False)
