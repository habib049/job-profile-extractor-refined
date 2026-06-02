$(document).ready(function () {
    let first        = document.getElementById('first')
    let langaugeSet  = document.getElementById('langaugeSet')
    let second       = document.getElementById('second')
    let secondSub    = document.getElementById('secondSub')

    let languageSetButton    = document.getElementById('languageSetButton')
    let tokenBtn             = document.getElementById('tokenButton')
    let languageFilter       = document.getElementById('languageFilter')
    let languageSpokenFilter = document.getElementById('languageSpokenFilter')
    let languageWrittenFilter= document.getElementById('languageWrittenFilter')
    let selectedLanguages    = document.getElementById('languages')
    let extractButton        = document.getElementById('extract')
    let extractLoading       = document.getElementById('skillExtract')
    let downloadBtn          = document.getElementById('downloadBtn')
    let rangeWrapper         = document.getElementById('rangeWrapper')
    let slider               = document.getElementById('distanceRange')
    let output               = document.getElementById('distanceOutput')

    // ── Custom multi/single select ────────────────────────────────
    function CustomSelect(id, isMulti) {
        let el       = document.getElementById(id)
        let trigger  = el.querySelector('.cs-trigger')
        let chips    = el.querySelector('.cs-chips')
        let searchEl = el.querySelector('.cs-search-input')
        let listEl   = el.querySelector('.cs-list')

        let opts     = []   // [{value, text, group}]
        let selected = new Set()

        function updateDisplay() {
            chips.innerHTML = ''
            if (selected.size === 0) {
                let ph = document.createElement('span')
                ph.className = 'cs-placeholder'
                ph.textContent = el.dataset.placeholder || 'Select…'
                chips.appendChild(ph)
                return
            }
            if (!isMulti) {
                let val  = Array.from(selected)[0]
                let opt  = opts.find(o => o.value === val)
                let span = document.createElement('span')
                span.className = 'cs-single-label'
                span.textContent = opt ? opt.text : val
                chips.appendChild(span)
            } else {
                selected.forEach(function (val) {
                    let opt = opts.find(o => o.value === val)
                    if (!opt) return
                    let chip = document.createElement('span')
                    chip.className = 'cs-chip'
                    chip.dataset.value = val
                    chip.innerHTML = '<span>' + opt.text + '</span>'
                        + '<button class="cs-chip-remove" type="button">×</button>'
                    chips.appendChild(chip)
                })
            }
        }

        function renderList(query) {
            listEl.innerHTML = ''
            let q = (query || '').toLowerCase()
            let lastGroup = null
            let count = 0

            opts.forEach(function (opt) {
                if (q && !opt.text.toLowerCase().includes(q)) return
                if (opt.group && opt.group !== lastGroup) {
                    lastGroup = opt.group
                    let g = document.createElement('div')
                    g.className = 'cs-group-label'
                    g.textContent = opt.group
                    listEl.appendChild(g)
                }
                let item = document.createElement('div')
                item.className = 'cs-item' + (selected.has(opt.value) ? ' selected' : '')
                item.dataset.value = opt.value
                item.innerHTML = '<span class="cs-item-check">'
                    + (selected.has(opt.value) ? '✓' : '')
                    + '</span><span>' + opt.text + '</span>'
                listEl.appendChild(item)
                count++
            })

            if (count === 0) {
                let empty = document.createElement('div')
                empty.className = 'cs-empty'
                empty.textContent = q ? 'No results for "' + query + '"' : 'No options'
                listEl.appendChild(empty)
            }
        }

        function openDropdown() {
            el.classList.add('open')
            searchEl.value = ''
            renderList('')
            searchEl.focus()
        }

        function closeDropdown() {
            el.classList.remove('open')
        }

        trigger.addEventListener('click', function (e) {
            if (e.target.closest('.cs-chip-remove')) return
            el.classList.contains('open') ? closeDropdown() : openDropdown()
        })

        chips.addEventListener('click', function (e) {
            let btn = e.target.closest('.cs-chip-remove')
            if (!btn) return
            let val = btn.closest('.cs-chip').dataset.value
            selected.delete(val)
            updateDisplay()
            renderList(searchEl.value)
        })

        listEl.addEventListener('click', function (e) {
            let item = e.target.closest('.cs-item')
            if (!item) return
            let val = item.dataset.value
            if (!isMulti) selected.clear()
            selected.has(val) ? selected.delete(val) : selected.add(val)
            updateDisplay()
            renderList(searchEl.value)
            if (!isMulti) closeDropdown()
        })

        searchEl.addEventListener('input', function () { renderList(this.value) })
        searchEl.addEventListener('click', function (e) { e.stopPropagation() })

        document.addEventListener('click', function (e) {
            if (!el.contains(e.target)) closeDropdown()
        })

        // Public API
        this.addOption = function (value, text, group) {
            opts.push({ value: value, text: text, group: group || null })
        }
        this.clear = function () {
            opts = []
            selected.clear()
            updateDisplay()
            listEl.innerHTML = ''
        }
        this.getValues = function () { return Array.from(selected) }

        updateDisplay()
    }

    // ── Tag input ─────────────────────────────────────────────────
    function TagInput(id) {
        let el      = document.getElementById(id)
        let tagList = el.querySelector('.tag-list')
        let input   = el.querySelector('.tag-field')
        let tags    = []

        function render() {
            tagList.innerHTML = ''
            tags.forEach(function (tag, i) {
                let span = document.createElement('span')
                span.className = 'tag'
                span.innerHTML = '<span>' + tag + '</span>'
                    + '<button class="tag-remove" type="button" data-i="' + i + '">×</button>'
                tagList.appendChild(span)
            })
        }

        function addTag(val) {
            val = val.replace(/,/g, '').trim()
            if (val && !tags.includes(val)) { tags.push(val); render() }
        }

        input.addEventListener('keydown', function (e) {
            if ((e.key === 'Enter' || e.key === ',') && this.value.trim()) {
                e.preventDefault()
                addTag(this.value)
                this.value = ''
            } else if (e.key === 'Backspace' && !this.value && tags.length) {
                tags.pop(); render()
            }
        })

        tagList.addEventListener('click', function (e) {
            let btn = e.target.closest('.tag-remove')
            if (!btn) return
            tags.splice(+btn.dataset.i, 1); render()
        })

        el.addEventListener('click', function () { input.focus() })

        this.getValues = function () { return [...tags] }
        this.clear     = function () { tags = []; render() }
    }

    // ── Component instances (created after DOM is ready) ──────────
    let categoriesSelect = new CustomSelect('categories', true)
    let locationsSelect  = new CustomSelect('locations', false)
    let skillTagInput    = new TagInput('skill')

    // ── Toast notifications ───────────────────────────────────────
    function showToast(message, type) {
        type = type || 'error'
        let container = document.getElementById('toastContainer')
        let toast = document.createElement('div')
        toast.className = 'toast toast-' + type
        toast.textContent = message
        container.appendChild(toast)
        setTimeout(function () {
            toast.style.opacity = '0'
            toast.style.transition = 'opacity 0.4s'
            setTimeout(function () { container.removeChild(toast) }, 400)
        }, 3500)
    }

    // ── Step indicator ────────────────────────────────────────────
    function setStep(n) {
        for (let i = 1; i <= 4; i++) {
            let el = document.getElementById('step-' + i)
            el.classList.remove('active', 'done')
            if (i < n)        el.classList.add('done')
            else if (i === n) el.classList.add('active')
        }
    }

    // ── Token ────────────────────────────────────────────────────
    tokenBtn.onclick = function () {
        let token = document.getElementById('token').value
        if (token.length !== 0) {
            $.ajax({ url: '/set-token', data: { token: token }, type: 'POST' })
            tokenValidated(JSON.stringify({ Valid: true }))
        } else {
            showToast('Please enter your auth token.', 'error')
        }
    }

    function tokenValidated(response) {
        response = JSON.parse(response)
        if (response['Valid']) {
            first.style.display = 'none'
            langaugeSet.style.display = 'block'
            setStep(2)

            languageSetButton.onclick = function (e) {
                e.preventDefault()
                $.ajax({
                    url: '/set-language',
                    data: { langauge: selectedLanguages.options[selectedLanguages.selectedIndex].value },
                    type: 'POST',
                    success: function () {
                        langaugeSet.style.display = 'none'

                        output.textContent = slider.value
                        slider.oninput = function () { output.textContent = this.value }

                        second.style.display = 'block'
                        setStep(3)

                        let loading       = document.getElementById('loading1')
                        let searchButton  = document.getElementById('search')
                        let searchOptions = document.getElementById('searchOptions')

                        searchButton.onclick = function () {
                            let category     = document.getElementById('category').value
                            let location     = document.getElementById('location').value
                            let skills_array = skillTagInput.getValues()

                            if (location.length > 1 || category.length > 1 || skills_array.length > 0) {
                                loading.style.display = 'flex'
                                $.ajax({
                                    url: '/search',
                                    data: { category: category, location: location, skill: skills_array },
                                    type: 'POST',
                                    success: function (response) {
                                        secondSub.style.display = 'block'
                                        downloadBtn.style.display = 'none'
                                        loadSearchResults(response)
                                        loading.style.display = 'none'
                                    },
                                    error: function (error) {
                                        showToast('Search failed. Try again.', 'error')
                                        loading.style.display = 'none'
                                        console.log(error)
                                    }
                                })
                            } else {
                                showToast('Fill in at least one search field.', 'error')
                            }
                        }

                        function loadSearchResults(response) {
                            response = JSON.parse(response)
                            let occupations     = response['categories']['occupations']
                            let classifications = response['categories']['classifications']
                            let localities      = response['locations']['locals']
                            let cantons         = response['locations']['cantons']

                            categoriesSelect.clear()
                            locationsSelect.clear()

                            occupations.forEach(function (el) {
                                categoriesSelect.addOption(el['id'], el['name'], 'Occupations')
                            })
                            if (classifications.length > 0) {
                                classifications.forEach(function (el) {
                                    categoriesSelect.addOption(el['id'], el['name'], 'Classifications')
                                })
                            }

                            localities.forEach(function (el) {
                                locationsSelect.addOption(el['id'], el['name'], 'Locality')
                            })
                            if (cantons.length > 0) {
                                cantons.forEach(function (el) {
                                    locationsSelect.addOption(el['code'], el['name'], 'Cantons')
                                })
                            }

                            searchOptions.style.display = 'block'
                            extractButton.style.display = 'block'
                            rangeWrapper.style.display  = 'block'
                            get_profiles()
                        }
                    },
                    error: function (error) {
                        showToast('Language setup failed. Try again.', 'error')
                        console.log(error)
                    }
                })
            }
        } else {
            showToast('Token is invalid. Please check and retry.', 'error')
        }

        function get_profiles() {
            let countLoading        = document.getElementById('countLoading')
            let profileCountConfirm = document.getElementById('profileCountConfirm')
            let profileCountDisplay = document.getElementById('profileCountDisplay')
            let profileCountInput   = document.getElementById('profileCountInput')
            let confirmExtractBtn   = document.getElementById('confirmExtract')
            let cancelExtractBtn    = document.getElementById('cancelExtract')

            function getFormData() {
                let locationVals = locationsSelect.getValues()
                return {
                    categories:      JSON.stringify(categoriesSelect.getValues()),
                    location:        locationVals.length > 0 ? locationVals[0] : '',
                    distance:        slider.value,
                    langauge:        languageFilter.options[languageFilter.selectedIndex].value,
                    written:         languageWrittenFilter.options[languageWrittenFilter.selectedIndex].value,
                    spoken:          languageSpokenFilter.options[languageSpokenFilter.selectedIndex].value,
                    degree:          document.getElementById('filterTraining').value,
                    graduation:      document.getElementById('filterGraduation').value,
                    experience:      document.getElementById('filterExperience').value,
                    availability:    document.getElementById('filterAvailability').value,
                    workload_min:    document.getElementById('filterWorkloadMin').value,
                    workload_max:    document.getElementById('filterWorkloadMax').value,
                    driving_licence: document.getElementById('filterDrivingLicence').value,
                    work_form:       document.getElementById('filterWorkForm').value
                }
            }

            extractButton.onclick = function () {
                extractButton.style.display  = 'none'
                countLoading.style.display   = 'flex'

                $.ajax({
                    url:  '/count-profiles',
                    data: getFormData(),
                    type: 'POST',
                    success: function (response) {
                        response = JSON.parse(response)
                        let total = response['count']
                        countLoading.style.display = 'none'

                        if (total === 0) {
                            extractButton.style.display = 'block'
                            showToast('No profiles found matching your search.', 'info')
                            return
                        }

                        profileCountDisplay.textContent = total
                        profileCountInput.max           = total
                        profileCountInput.value         = total
                        profileCountConfirm.style.display = 'block'
                    },
                    error: function (error) {
                        showToast('Count failed. Try again.', 'error')
                        countLoading.style.display  = 'none'
                        extractButton.style.display = 'block'
                        console.log(error)
                    }
                })
            }

            cancelExtractBtn.onclick = function () {
                profileCountConfirm.style.display = 'none'
                extractButton.style.display       = 'block'
            }

            confirmExtractBtn.onclick = function () {
                let total = parseInt(profileCountInput.max)
                let limit = parseInt(profileCountInput.value)
                if (isNaN(limit) || limit < 1) limit = 1
                if (limit > total) limit = total

                profileCountConfirm.style.display = 'none'
                extractLoading.style.display      = 'flex'

                let data = getFormData()
                data.limit = limit

                $.ajax({
                    url:  '/extract',
                    data: data,
                    type: 'POST',
                    success: function () {
                        downloadBtn.style.display    = 'block'
                        extractLoading.style.display = 'none'
                        setStep(4)

                        document.getElementById('downloadButton').onclick = function () {
                            setTimeout(renew, 1500)
                        }
                    },
                    error: function (error) {
                        showToast('Extraction failed. Try again.', 'error')
                        extractLoading.style.display = 'none'
                        extractButton.style.display  = 'block'
                        console.log(error)
                    }
                })
            }
        }
    }

    function renew() {
        secondSub.style.display = 'none'
        setStep(3)
    }
})
