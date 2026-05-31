$(document).ready(function () {
    let first = document.getElementById('first')
    let langaugeSet = document.getElementById('langaugeSet')
    let second = document.getElementById('second')
    let secondSub = document.getElementById('secondSub')

    let selectedCategories = []

    let languageSetButton = document.getElementById('languageSetButton')
    let tokenBtn = document.getElementById('tokenButton')
    let tokenCheckLoading = document.getElementById('tokenCheck')

    let languageFilter = document.getElementById('languageFilter')
    let languageSpokenFilter = document.getElementById('languageSpokenFilter')
    let languageWrittenFilter = document.getElementById('languageWrittenFilter')

    let selectedCategory = document.getElementById('categories')
    let selectedLocation = document.getElementById('locations')
    let selectedLanguages = document.getElementById('languages')
    let extractButton = document.getElementById('extract')
    let extractLoading = document.getElementById('skillExtract')
    let downloadBtn = document.getElementById('downloadBtn')
    let rangeWrapper = document.getElementById('rangeWrapper')

    let slider = document.getElementById("distanceRange");
    let output = document.getElementById("distanceOutput");

    let selectedCategoriesInput = document.getElementById('selectedCategoriesInput')
    let addMoreCategories = document.getElementById('addMoreCategories')


    tokenBtn.onclick = (e) => {
        let token = document.getElementById('token').value
        if (token.length !== 0) {
            tokenCheckLoading.style.display = 'block'
            $.ajax({
                url: '/set-token', data: {
                    token: token
                }, type: 'POST', success: function (response) {
                    tokenValidated(response)
                }, error: function (error) {
                    alert("Something try again. Reload the system")
                    console.log(error);
                }
            });
        } else {
            alert('Add token')
        }
    }

    function tokenValidated(response) {
        response = JSON.parse(response)
        console.log(response)
        if (response['Valid']) {

            tokenCheckLoading.style.display = 'none'
            first.style.display = 'none'

            langaugeSet.style.display = 'block'
            languageSetButton.onclick = (e) => {
                e.preventDefault()
                $.ajax({
                    url: '/set-language', data: {
                        langauge: selectedLanguages.options[selectedLanguages.selectedIndex].value,
                    }, type: 'POST', success: function (response) {
                        langaugeSet.style.display = 'none'

                        output.value = slider.value;
                        slider.oninput = function () {
                            output.value = this.value;
                        }


                        second.style.display = 'block'

                        let loading = document.getElementById('loading1')
                        let searchButton = document.getElementById('search')

                        let searchOptions = document.getElementById('searchOptions')
                        let extractButton = document.getElementById('extract')

                        let searchedCategories = document.getElementById('categories')
                        let searchedLocations = document.getElementById('locations')

                        searchButton.onclick = (e) => {

                            let category = document.getElementById('category').value
                            let location = document.getElementById('location').value
                            let skills = document.getElementById('skill').value
                            if (skills) {
                                var skills_array = skills.split(",")
                            }

                            if (location.length > 1 || category.length > 1 || skills.length > 1) {
                                loading.style.display = 'block'
                                $.ajax({
                                    url: '/search', data: {
                                        category: category, location: location, skill: skills_array
                                    }, type: 'POST', success: function (response) {
                                        secondSub.style.display = 'block'
                                        downloadBtn.style.display = 'none'
                                        loadSearchResults(response)
                                        loading.style.display = 'none'
                                    }, error: function (error) {
                                        alert("Something try again. Reload the system")
                                        console.log(error);
                                        loading.style.display = 'none'
                                    }
                                });
                            } else {
                                alert("Add proper input")
                            }
                        }

                        function loadSearchResults(response) {
                            console.log(response)
                            response = JSON.parse(response)
                            let occupations = response["categories"]['occupations']
                            let classifications = response["categories"]['classifications']
                            let localities = response["locations"]['locals']
                            let cantons = response["locations"]['cantons']

                            $("#categories").empty()
                            $("#locations").empty()

                            let newOption1 = new Option('Occupations', 'sep');
                            newOption1.disabled = true
                            newOption1.style.backgroundColor = '#99ed75'
                            searchedCategories.add(newOption1)

                            let i = 0
                            occupations.forEach(element => {
                                let newOption = new Option(element['name'], element['id']);
                                if (i === 0)
                                    newOption.selected = true
                                i++
                                searchedCategories.add(newOption)

                            })

                            if (classifications.length > 0) {
                                let newOption1 = new Option('Classifications', 'sep');
                                newOption1.disabled = true
                                newOption1.style.backgroundColor = '#a1cde3'
                                searchedCategories.add(newOption1)
                                classifications.forEach(element => {
                                    let newOption = new Option(element['name'], element['id']);
                                    searchedCategories.add(newOption)
                                })
                            }


                            let newOption = new Option('Locality', 'sep');
                            newOption.disabled = true
                            newOption.style.backgroundColor = '#99ed75'
                            searchedLocations.add(newOption)

                            localities.forEach(element => {
                                let newOption = new Option(element['name'], element['id']);
                                searchedLocations.add(newOption)
                            })

                            if (cantons.length > 0) {
                                let newOption1 = new Option('Cantons', 'sep');
                                newOption1.disabled = true
                                newOption1.style.backgroundColor = '#a1cde3'
                                searchedLocations.add(newOption1)

                                cantons.forEach(element => {
                                    let newOption = new Option(element['name'], element['code']);
                                    searchedLocations.add(newOption)
                                })
                            }
                            searchOptions.style.display = 'block'
                            extractButton.style.display = 'block'
                            rangeWrapper.style.display = 'block'
                            multipleSearch()
                            get_profiles()
                        }

                    }, error: function (error) {
                        alert("Something try again. Reload the system")
                        console.log(error);
                    }
                });
            }

        } else {
            tokenCheckLoading.style.display = 'none'
            alert('Token Invalid')
        }

        function multipleSearch() {
            addMoreCategories.onclick = (e) => {
                selectedCategories.push(...getSelectValues(selectedCategory))
                let inputValue = selectedCategoriesInput.value
                if (inputValue)
                    selectedCategoriesInput.value = inputValue + ', ' + getSelectTexts(selectedCategory).join(', ')
                else
                    selectedCategoriesInput.value = getSelectTexts(selectedCategory).join(', ')
                console.log(selectedCategories)
            }
        }

        function get_profiles() {
            console.log(downloadBtn)
            extractButton.onclick = (e) => {

                extractLoading.style.display = 'block'
                let categories = null
                if (selectedCategories.length > 0) {
                    categories = JSON.stringify(selectedCategories)
                } else {
                    categories = JSON.stringify(getSelectValues(selectedCategory))
                }

                if (selectedLocation.children.length > 1) {
                    var locations = selectedLocation.options[selectedLocation.selectedIndex].value
                } else {
                    locations = ''
                }


                $.ajax({
                    url: '/extract',
                    data: {
                        categories: categories,
                        location: locations,
                        distance: slider.value, langauge: languageFilter.options[languageFilter.selectedIndex].value,
                        written: languageWrittenFilter.options[languageWrittenFilter.selectedIndex].value,
                        spoken: languageSpokenFilter.options[languageSpokenFilter.selectedIndex].value

                    }, type: 'POST', success: function (response) {
                        console.log(response)
                        downloadBtn.style.display = 'block'
                        extractLoading.style.display = 'none'

                        document.getElementById('downloadButton').onclick = (e) => {
                            selectedCategories = []
                            setTimeout(renew, 1500)
                        }

                    }, error: function (error) {
                        alert("Something try again. Reload the system")
                        extractLoading.style.display = 'none'
                        console.log(error);
                    }
                });
            }
        }
    }

    function renew() {
        secondSub.style.display = 'none'

    }

    function getSelectValues(select) {
        let result = [];
        let options = select && select.options;
        let opt;

        for (let i = 0, iLen = options.length; i < iLen; i++) {
            opt = options[i];

            if (opt.selected) {
                result.push(opt.value);
            }
        }
        return result;
    }

    function getSelectTexts(select) {
        let result = [];
        let options = select && select.options;
        let opt;

        for (let i = 0, iLen = options.length; i < iLen; i++) {
            opt = options[i];

            if (opt.selected) {
                result.push(opt.text);
            }
        }
        return result;
    }
});